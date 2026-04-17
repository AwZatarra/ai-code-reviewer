import type { FastifyPluginAsync } from "fastify";
import { AstService } from "../modules/ast/ast.service.js";
import { GithubClient } from "../modules/github/github.client.js";
import { GithubService } from "../modules/github/github.service.js";
import { GithubCommentService } from "../modules/github/github-comment.service.js";
import { ReviewRepository } from "../modules/review/review.repository.js";
import { ReviewContextService } from "../modules/review/review-context.service.js";
import { ReviewCommentService } from "../modules/review/review-comment.service.js";
import type { GithubPullRequestWebhookPayload } from "../modules/github/github.types.js";
import { ReviewLlmService } from "../modules/llm/review-llm.service.js";
import type { ReviewFindingOutput } from "../modules/llm/review.schema.js";
import { RetrievalService } from "../modules/retrieval/retrieval.service.js";
import { RetrievalSuppressionService } from "../modules/retrieval/retrieval-suppression.service.js";
import { ReviewFilterService } from "../modules/review/review-filter.service.js";
import { VectorRetrievalService } from "../modules/retrieval/vector-retrieval.service.js";

export const reviewRoutes: FastifyPluginAsync = async (app) => {
  const reviewRepository = new ReviewRepository();
  const githubClient = new GithubClient();
  const githubService = new GithubService(githubClient);
  const githubCommentService = new GithubCommentService(githubClient);
  const astService = new AstService();
  const reviewContextService = new ReviewContextService(githubClient, astService);
  const reviewLlmService = new ReviewLlmService();
  const reviewCommentService = new ReviewCommentService();
  const retrievalService = new RetrievalService(reviewRepository);
    const vectorRetrievalService = new VectorRetrievalService();

  app.get("/reviews/:owner/:repo/:pullNumber", async (request, reply) => {
    const params = request.params as {
      owner: string;
      repo: string;
      pullNumber: string;
    };

    const pullNumber = Number(params.pullNumber);

    if (!Number.isInteger(pullNumber) || pullNumber <= 0) {
      return reply.status(400).send({
        ok: false,
        error: "INVALID_PULL_NUMBER",
        message: "pullNumber must be a positive integer"
      });
    }

    const result = await reviewRepository.getPullRequestByRepoAndNumber(
      params.owner,
      params.repo,
      pullNumber
    );

    if (!result) {
      return reply.status(404).send({
        ok: false,
        error: "PR_NOT_FOUND",
        message: "Pull request not found"
      });
    }

    return reply.send({
      ok: true,
      data: result
    });
  });

  app.get("/reviews/:owner/:repo/:pullNumber/context", async (request, reply) => {
    const params = request.params as {
      owner: string;
      repo: string;
      pullNumber: string;
    };

    const pullNumber = Number(params.pullNumber);

    if (!Number.isInteger(pullNumber) || pullNumber <= 0) {
      return reply.status(400).send({
        ok: false,
        error: "INVALID_PULL_NUMBER",
        message: "pullNumber must be a positive integer"
      });
    }

    const prDetails = await githubClient.getPullRequest(params.owner, params.repo, pullNumber);
    const changedFiles = await githubClient.listPullRequestFiles(params.owner, params.repo, pullNumber);

    const webhookLikePayload: GithubPullRequestWebhookPayload = {
      action: "opened",
      repository: {
        full_name: `${params.owner}/${params.repo}`,
        owner: {
          login: params.owner
        },
        name: params.repo
      },
      pull_request: {
        number: pullNumber,
        title: prDetails.title,
        body: prDetails.body,
        html_url: prDetails.html_url,
        diff_url: prDetails.diff_url
      }
    };

    const prContext = await githubService.buildPullRequestContextFromWebhook(webhookLikePayload);
    prContext.changedFiles = changedFiles;

    const reviewContext = await reviewContextService.build(prContext);

    return reply.send({
      ok: true,
      data: reviewContext
    });
  });

  app.get("/reviews/:owner/:repo/:pullNumber/retrieval", async (request, reply) => {
    const params = request.params as {
      owner: string;
      repo: string;
      pullNumber: string;
    };

    const pullNumber = Number(params.pullNumber);

    if (!Number.isInteger(pullNumber) || pullNumber <= 0) {
      return reply.status(400).send({
        ok: false,
        error: "INVALID_PULL_NUMBER",
        message: "pullNumber must be a positive integer"
      });
    }

    const existingPr = await reviewRepository.getPullRequestByRepoAndNumber(
      params.owner,
      params.repo,
      pullNumber
    );

    const prDetails = await githubClient.getPullRequest(params.owner, params.repo, pullNumber);
    const changedFiles = await githubClient.listPullRequestFiles(params.owner, params.repo, pullNumber);

    const webhookLikePayload: GithubPullRequestWebhookPayload = {
      action: "opened",
      repository: {
        full_name: `${params.owner}/${params.repo}`,
        owner: {
          login: params.owner
        },
        name: params.repo
      },
      pull_request: {
        number: pullNumber,
        title: prDetails.title,
        body: prDetails.body,
        html_url: prDetails.html_url,
        diff_url: prDetails.diff_url
      }
    };

    const prContext = await githubService.buildPullRequestContextFromWebhook(webhookLikePayload);
    prContext.changedFiles = changedFiles;

    const reviewContext = await reviewContextService.build(prContext);

    const historical = await retrievalService.getHistoricalContextForRepo({
      owner: params.owner,
      repo: params.repo,
      excludePullRequestId: existingPr?.id,
      currentContext: reviewContext
    });

    const suppressionService = new RetrievalSuppressionService();
    const suppressedPatterns = suppressionService.buildSuppressedPatterns(historical);

    return reply.send({
      ok: true,
      data: {
        historical,
        suppressedPatterns
      }
    });
  });

  app.post("/reviews/:owner/:repo/:pullNumber/run", async (request, reply) => {
    const params = request.params as {
      owner: string;
      repo: string;
      pullNumber: string;
    };

    const pullNumber = Number(params.pullNumber);

    if (!Number.isInteger(pullNumber) || pullNumber <= 0) {
      return reply.status(400).send({
        ok: false,
        error: "INVALID_PULL_NUMBER",
        message: "pullNumber must be a positive integer"
      });
    }

    const existingPr = await reviewRepository.getPullRequestByRepoAndNumber(
      params.owner,
      params.repo,
      pullNumber
    );

    if (!existingPr) {
      return reply.status(404).send({
        ok: false,
        error: "PR_NOT_FOUND",
        message: "Pull request not found. Trigger webhook first or persist the PR before running review."
      });
    }

    const prDetails = await githubClient.getPullRequest(params.owner, params.repo, pullNumber);
    const changedFiles = await githubClient.listPullRequestFiles(params.owner, params.repo, pullNumber);

    const webhookLikePayload: GithubPullRequestWebhookPayload = {
      action: "opened",
      repository: {
        full_name: `${params.owner}/${params.repo}`,
        owner: {
          login: params.owner
        },
        name: params.repo
      },
      pull_request: {
        number: pullNumber,
        title: prDetails.title,
        body: prDetails.body,
        html_url: prDetails.html_url,
        diff_url: prDetails.diff_url
      }
    };

    const prContext = await githubService.buildPullRequestContextFromWebhook(webhookLikePayload);
    prContext.changedFiles = changedFiles;

    const reviewContext = await reviewContextService.build(prContext);
    const historicalContext = await retrievalService.getHistoricalContextForRepo({
      owner: params.owner,
      repo: params.repo,
      excludePullRequestId: existingPr.id,
      currentContext: reviewContext
    });

    const suppressionService = new RetrievalSuppressionService();
    const suppressedPatterns = suppressionService.buildSuppressedPatterns(historicalContext);

    const llmResult = await reviewLlmService.runReview({
      context: reviewContext,
      historicalContext,
      suppressedPatterns
    });

    const reviewFilterService = new ReviewFilterService();
    const filterResult = reviewFilterService.filterSuppressedFindings(
      llmResult,
      suppressedPatterns
    );

    const savedReview = await reviewRepository.createReviewForPullRequest({
      pullRequestId: existingPr.id,
      provider: "openai",
      result: filterResult.filteredReview
    });

    return reply.send({
      ok: true,
      message: "Review executed and persisted",
      data: {
        reviewId: savedReview.id,
        summary: savedReview.summary,
        findingsCount: savedReview.findings.length,
        findings: savedReview.findings,
        historicalSignals: {
          accepted: historicalContext.accepted.length,
          rejected: historicalContext.rejected.length,
          partiallyUseful: historicalContext.partiallyUseful.length
        },
        suppressedPatternsCount: suppressedPatterns.length,
        suppressedFindingsCount: filterResult.suppressedFindings.length,
        suppressedFindings: filterResult.suppressedFindings
      }
    });
  });

  app.post("/reviews/:reviewId/publish", async (request, reply) => {
    const params = request.params as { reviewId: string };
    const query = request.query as { dryRun?: string };

    const dryRun = query.dryRun !== "false";

    const review = await reviewRepository.getReviewById(params.reviewId);

    if (!review) {
      return reply.status(404).send({
        ok: false,
        error: "REVIEW_NOT_FOUND",
        message: "Review not found"
      });
    }

    const typedFindings: ReviewFindingOutput[] = review.findings.map(
      (finding: typeof review.findings[number]) => ({
        type: finding.type as ReviewFindingOutput["type"],
        severity: finding.severity as ReviewFindingOutput["severity"],
        confidence: finding.confidence,
        file: finding.file,
        line: finding.line,
        title: finding.title,
        explanation: finding.explanation,
        suggestion: finding.suggestion
      })
    );

    const body = reviewCommentService.buildCommentBody({
      summary: review.summary,
      findings: typedFindings
    });

    const dedupeHash = reviewCommentService.buildDedupeHash({
      summary: review.summary,
      findings: typedFindings
    });

    if (!dryRun) {
      const existingPublishedComment =
        await reviewRepository.getLatestPublishedCommentByDedupeHash(
          review.id,
          dedupeHash
        );

      if (existingPublishedComment) {
        return reply.send({
          ok: true,
          message: "Equivalent published comment already exists for this review",
          data: {
            skipped: true,
            reason: "duplicate_published_comment",
            existingCommentId: existingPublishedComment.id,
            dryRun: false
          }
        });
      }
    }

    if (dryRun) {
      const savedComment = await reviewRepository.createReviewComment({
        reviewId: review.id,
        provider: "github",
        externalId: null,
        status: "dry_run",
        body,
        dedupeHash,
        dryRun: true
      });

      return reply.send({
        ok: true,
        message: "Dry run comment generated",
        data: {
          commentId: savedComment.id,
          dryRun: true,
          body
        }
      });
    }

    const publishResult = await githubCommentService.publishIssueComment({
      owner: review.pullRequest.repository.owner,
      repo: review.pullRequest.repository.name,
      issueNumber: review.pullRequest.externalNumber,
      body
    });

    const savedComment = await reviewRepository.createReviewComment({
      reviewId: review.id,
      provider: "github",
      externalId: String(publishResult.id),
      status: "published",
      body,
      dedupeHash,
      dryRun: false
    });

    return reply.send({
      ok: true,
      message: "Comment published",
      data: {
        commentId: savedComment.id,
        externalCommentId: publishResult.id,
        dryRun: false
      }
    });
  });

    app.get("/reviews/:owner/:repo/:pullNumber/vector-retrieval", async (request, reply) => {
    const params = request.params as {
      owner: string;
      repo: string;
      pullNumber: string;
    };

    const pullNumber = Number(params.pullNumber);

    if (!Number.isInteger(pullNumber) || pullNumber <= 0) {
      return reply.status(400).send({
        ok: false,
        error: "INVALID_PULL_NUMBER",
        message: "pullNumber must be a positive integer"
      });
    }

    const prDetails = await githubClient.getPullRequest(params.owner, params.repo, pullNumber);
    const changedFiles = await githubClient.listPullRequestFiles(params.owner, params.repo, pullNumber);

    const webhookLikePayload: GithubPullRequestWebhookPayload = {
      action: "opened",
      repository: {
        full_name: `${params.owner}/${params.repo}`,
        owner: {
          login: params.owner
        },
        name: params.repo
      },
      pull_request: {
        number: pullNumber,
        title: prDetails.title,
        body: prDetails.body,
        html_url: prDetails.html_url,
        diff_url: prDetails.diff_url
      }
    };

    const prContext = await githubService.buildPullRequestContextFromWebhook(webhookLikePayload);
    prContext.changedFiles = changedFiles;

    const reviewContext = await reviewContextService.build(prContext);

    const matches = await vectorRetrievalService.searchSimilarHistoricalFindings({
      owner: params.owner,
      repo: params.repo,
      repoFullName: reviewContext.repoFullName,
      title: reviewContext.title,
      description: reviewContext.description,
      files: reviewContext.reviewableFiles.map((f) => ({
        filePath: f.filePath,
        patch: f.patch,
        symbols: f.symbols
      })),
      excludePullRequestNumber: pullNumber
    });

    return reply.send({
      ok: true,
      data: matches
    });
  });
};