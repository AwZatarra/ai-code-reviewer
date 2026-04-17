import { env } from "../../config/env.js";
import { AstService } from "../ast/ast.service.js";
import { GithubClient } from "../github/github.client.js";
import { GithubCommentService } from "../github/github-comment.service.js";
import { GithubService } from "../github/github.service.js";
import type { GithubPullRequestWebhookPayload } from "../github/github.types.js";
import { ReviewLlmService } from "../llm/review-llm.service.js";
import type { ReviewFindingOutput } from "../llm/review.schema.js";
import { RetrievalService } from "../retrieval/retrieval.service.js";
import { RetrievalSuppressionService } from "../retrieval/retrieval-suppression.service.js";
import { logger } from "../../shared/logger.js";
import { ReviewCommentService } from "./review-comment.service.js";
import { ReviewContextService } from "./review-context.service.js";
import { ReviewRepository } from "./review.repository.js";
import { ReviewFilterService } from "./review-filter.service.js";
import { VectorRetrievalService } from "../retrieval/vector-retrieval.service.js";

export class ReviewOrchestratorService {
  private readonly githubClient = new GithubClient();
  private readonly githubService = new GithubService(this.githubClient);
  private readonly githubCommentService = new GithubCommentService(this.githubClient);
  private readonly astService = new AstService();
  private readonly reviewContextService = new ReviewContextService(this.githubClient, this.astService);
  private readonly reviewLlmService = new ReviewLlmService();
  private readonly reviewCommentService = new ReviewCommentService();
  private readonly reviewRepository = new ReviewRepository();
  private readonly retrievalService = new RetrievalService(this.reviewRepository);
  private readonly suppressionService = new RetrievalSuppressionService();
  private readonly reviewFilterService = new ReviewFilterService();
  private readonly vectorRetrievalService = new VectorRetrievalService();

  async runFromWebhook(params: {
    pullRequestId: string;
    owner: string;
    repo: string;
    pullNumber: number;
  }) {
    if (!env.AUTO_REVIEW_ENABLED) {
      await this.reviewRepository.updatePullRequestPipelineStatus({
        pullRequestId: params.pullRequestId,
        latestReviewStatus: "disabled",
        latestPublishStatus: "disabled",
        latestReviewError: null,
        latestPublishError: null
      });

      return {
        reviewStatus: "disabled",
        publishStatus: "disabled"
      };
    }

    await this.reviewRepository.updatePullRequestPipelineStatus({
      pullRequestId: params.pullRequestId,
      latestReviewStatus: "running",
      latestPublishStatus: null,
      latestReviewError: null,
      latestPublishError: null
    });

    const prDetails = await this.githubClient.getPullRequest(params.owner, params.repo, params.pullNumber);
    const changedFiles = await this.githubClient.listPullRequestFiles(params.owner, params.repo, params.pullNumber);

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
        number: params.pullNumber,
        title: prDetails.title,
        body: prDetails.body,
        html_url: prDetails.html_url,
        diff_url: prDetails.diff_url
      }
    };

    const prContext = await this.githubService.buildPullRequestContextFromWebhook(webhookLikePayload);
    prContext.changedFiles = changedFiles;

    const reviewContext = await this.reviewContextService.build(prContext);

    if (reviewContext.reviewableFiles.length === 0) {
      await this.reviewRepository.updatePullRequestPipelineStatus({
        pullRequestId: params.pullRequestId,
        latestReviewStatus: "skipped_no_reviewable_files",
        latestPublishStatus: "skipped_no_reviewable_files",
        latestReviewError: null,
        latestPublishError: null
      });

      return {
        reviewStatus: "skipped_no_reviewable_files",
        publishStatus: "skipped_no_reviewable_files"
      };
    }

    let savedReviewId: string | null = null;

    try {
      const historicalContext = await this.retrievalService.getHistoricalContextForRepo({
        owner: params.owner,
        repo: params.repo,
        excludePullRequestId: params.pullRequestId,
        currentContext: reviewContext
      });

      const suppressedPatterns =
        this.suppressionService.buildSuppressedPatterns(historicalContext);

      const llmResult = await this.reviewLlmService.runReview({
        context: reviewContext,
        historicalContext,
        suppressedPatterns
      });

      const filterResult = this.reviewFilterService.filterSuppressedFindings(
        llmResult,
        suppressedPatterns
      );

      const savedReview = await this.reviewRepository.createReviewForPullRequest({
        pullRequestId: params.pullRequestId,
        provider: "openai",
        result: filterResult.filteredReview
      });

      savedReviewId = savedReview.id;

      for (const finding of savedReview.findings) {
        const findingWithContext = await this.reviewRepository.getFindingWithContext(finding.id);
        const latestFeedback = findingWithContext?.feedback[0];

        if (!findingWithContext || !latestFeedback) {
          continue;
        }

        await this.vectorRetrievalService.upsertFindingEmbedding({
          findingId: findingWithContext.id,
          reviewId: findingWithContext.reviewId,
          repositoryFullName: findingWithContext.review.pullRequest.repository.fullName,
          owner: findingWithContext.review.pullRequest.repository.owner,
          repo: findingWithContext.review.pullRequest.repository.name,
          pullRequestNumber: findingWithContext.review.pullRequest.externalNumber,
          verdict: latestFeedback.verdict,
          file: findingWithContext.file,
          type: findingWithContext.type,
          severity: findingWithContext.severity,
          title: findingWithContext.title,
          explanation: findingWithContext.explanation,
          suggestion: findingWithContext.suggestion,
          reason: latestFeedback.reason
        });
      }

      await this.reviewRepository.updatePullRequestPipelineStatus({
        pullRequestId: params.pullRequestId,
        latestReviewStatus: "completed",
        latestPublishStatus: env.AUTO_PUBLISH_REVIEW_COMMENTS ? "pending" : "disabled",
        latestReviewError: null,
        latestPublishError: null
      });

      if (!env.AUTO_PUBLISH_REVIEW_COMMENTS) {
        return {
          reviewStatus: "completed",
          publishStatus: "disabled",
          reviewId: savedReview.id,
          historicalSignals: {
            accepted: historicalContext.accepted.length,
            rejected: historicalContext.rejected.length,
            partiallyUseful: historicalContext.partiallyUseful.length
          },
          suppressedPatternsCount: suppressedPatterns.length,
          suppressedFindingsCount: filterResult.suppressedFindings.length,
          suppressedFindings: filterResult.suppressedFindings
        };
      }

      const typedFindings: ReviewFindingOutput[] = savedReview.findings.map(
        (finding: typeof savedReview.findings[number]) => ({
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

      if (typedFindings.length === 0 && !env.AUTO_PUBLISH_EMPTY_REVIEWS) {
        await this.reviewRepository.updatePullRequestPipelineStatus({
          pullRequestId: params.pullRequestId,
          latestReviewStatus: "completed",
          latestPublishStatus: "skipped_empty_review",
          latestReviewError: null,
          latestPublishError: null
        });

        return {
          reviewStatus: "completed",
          publishStatus: "skipped_empty_review",
          reviewId: savedReview.id,
          historicalSignals: {
            accepted: historicalContext.accepted.length,
            rejected: historicalContext.rejected.length,
            partiallyUseful: historicalContext.partiallyUseful.length
          },
          suppressedPatternsCount: suppressedPatterns.length,
          suppressedFindingsCount: filterResult.suppressedFindings.length,
          suppressedFindings: filterResult.suppressedFindings
        };
      }

      const body = this.reviewCommentService.buildCommentBody({
        summary: savedReview.summary,
        findings: typedFindings
      });

      const dedupeHash = this.reviewCommentService.buildDedupeHash({
        summary: savedReview.summary,
        findings: typedFindings
      });

      const existingPublishedComment =
        await this.reviewRepository.getLatestPublishedCommentByDedupeHash(
          savedReview.id,
          dedupeHash
        );

      if (existingPublishedComment) {
        await this.reviewRepository.updatePullRequestPipelineStatus({
          pullRequestId: params.pullRequestId,
          latestReviewStatus: "completed",
          latestPublishStatus: "skipped_duplicate_published_comment",
          latestReviewError: null,
          latestPublishError: null
        });

        return {
          reviewStatus: "completed",
          publishStatus: "skipped_duplicate_published_comment",
          reviewId: savedReview.id,
          historicalSignals: {
            accepted: historicalContext.accepted.length,
            rejected: historicalContext.rejected.length,
            partiallyUseful: historicalContext.partiallyUseful.length
          },
          suppressedPatternsCount: suppressedPatterns.length,
          suppressedFindingsCount: filterResult.suppressedFindings.length,
          suppressedFindings: filterResult.suppressedFindings
        };
      }

      const publishResult = await this.githubCommentService.publishIssueComment({
        owner: params.owner,
        repo: params.repo,
        issueNumber: params.pullNumber,
        body
      });

      await this.reviewRepository.createReviewComment({
        reviewId: savedReview.id,
        provider: "github",
        externalId: String(publishResult.id),
        status: "published",
        body,
        dedupeHash,
        dryRun: false
      });

      await this.reviewRepository.updatePullRequestPipelineStatus({
        pullRequestId: params.pullRequestId,
        latestReviewStatus: "completed",
        latestPublishStatus: "published",
        latestReviewError: null,
        latestPublishError: null
      });

      return {
        reviewStatus: "completed",
        publishStatus: "published",
        reviewId: savedReview.id,
        historicalSignals: {
          accepted: historicalContext.accepted.length,
          rejected: historicalContext.rejected.length,
          partiallyUseful: historicalContext.partiallyUseful.length
        },
        suppressedPatternsCount: suppressedPatterns.length,
        suppressedFindingsCount: filterResult.suppressedFindings.length,
        suppressedFindings: filterResult.suppressedFindings
      };
    } catch (error: unknown) {
      const typedError = error instanceof Error ? error : new Error("Unknown orchestrator error");

      logger.error("Automatic review pipeline failed", {
        pullRequestId: params.pullRequestId,
        reviewId: savedReviewId,
        message: typedError.message
      });

      await this.reviewRepository.updatePullRequestPipelineStatus({
        pullRequestId: params.pullRequestId,
        latestReviewStatus: savedReviewId ? "completed" : "failed",
        latestPublishStatus: savedReviewId ? "failed" : null,
        latestReviewError: savedReviewId ? null : typedError.message,
        latestPublishError: savedReviewId ? typedError.message : null
      });

      return {
        reviewStatus: savedReviewId ? "completed" : "failed",
        publishStatus: savedReviewId ? "failed" : null,
        error: typedError.message,
        reviewId: savedReviewId
      };
    }
  }
}