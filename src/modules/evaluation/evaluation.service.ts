import { AstService } from "../ast/ast.service.js";
import { GithubClient } from "../github/github.client.js";
import { GithubService } from "../github/github.service.js";
import type { GithubPullRequestWebhookPayload } from "../github/github.types.js";
import { ReviewLlmService } from "../llm/review-llm.service.js";
import type { HistoricalReviewContext } from "../retrieval/retrieval.types.js";
import { RetrievalService } from "../retrieval/retrieval.service.js";
import { RetrievalSuppressionService } from "../retrieval/retrieval-suppression.service.js";
import { ReviewContextService } from "../review/review-context.service.js";
import { ReviewFilterService } from "../review/review-filter.service.js";
import { ReviewRepository } from "../review/review.repository.js";
import type {
  EvaluationReport,
  EvaluationVariant,
  EvaluationVariantResult
} from "./evaluation.types.js";

export class EvaluationService {
  private readonly githubClient = new GithubClient();
  private readonly githubService = new GithubService(this.githubClient);
  private readonly astService = new AstService();
  private readonly reviewContextService = new ReviewContextService(this.githubClient, this.astService);
  private readonly reviewLlmService = new ReviewLlmService();
  private readonly reviewRepository = new ReviewRepository();
  private readonly retrievalService = new RetrievalService(this.reviewRepository);
  private readonly suppressionService = new RetrievalSuppressionService();
  private readonly reviewFilterService = new ReviewFilterService();

  async evaluatePullRequest(params: {
    owner: string;
    repo: string;
    pullNumber: number;
    persist?: boolean;
  }): Promise<EvaluationReport> {
    const prDetails = await this.githubClient.getPullRequest(
      params.owner,
      params.repo,
      params.pullNumber
    );
    const changedFiles = await this.githubClient.listPullRequestFiles(
      params.owner,
      params.repo,
      params.pullNumber
    );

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

    const prContext = await this.githubService.buildPullRequestContextFromWebhook(
      webhookLikePayload
    );
    prContext.changedFiles = changedFiles;

    const reviewContext = await this.reviewContextService.build(prContext);

    const existingPr = await this.reviewRepository.getPullRequestByRepoAndNumber(
      params.owner,
      params.repo,
      params.pullNumber
    );

    const variants: EvaluationVariant[] = [
      "baseline",
      "heuristic",
      "hybrid",
      "hybrid_with_suppression"
    ];

    const results: EvaluationVariantResult[] = [];

    for (const variant of variants) {
      const variantResult = await this.runVariant({
        variant,
        owner: params.owner,
        repo: params.repo,
        pullNumber: params.pullNumber,
        reviewContext,
        excludePullRequestId: existingPr?.id
      });

      results.push(variantResult);
    }

    const report: EvaluationReport = {
      repoFullName: reviewContext.repoFullName,
      pullRequestNumber: reviewContext.pullRequestNumber,
      variants: results
    };

    if (params.persist !== false && existingPr) {
      await this.reviewRepository.createEvaluationRun({
        repositoryId: existingPr.repositoryId,
        pullRequestId: existingPr.id,
        repoFullName: report.repoFullName,
        pullRequestNumber: report.pullRequestNumber,
        variants: report.variants.map((variant) => ({
          variant: variant.variant,
          summary: variant.summary,
          findingsCount: variant.findingsCount,
          suppressedFindingsCount: variant.suppressedFindingsCount,
          wouldPublishComment: variant.wouldPublishComment,
          historicalAccepted: variant.historicalSignals.accepted,
          historicalRejected: variant.historicalSignals.rejected,
          historicalPartial: variant.historicalSignals.partiallyUseful
        }))
      });
    }

    return report;
  }

  private async runVariant(params: {
    variant: EvaluationVariant;
    owner: string;
    repo: string;
    pullNumber: number;
    reviewContext: Awaited<ReturnType<ReviewContextService["build"]>>;
    excludePullRequestId?: string;
  }): Promise<EvaluationVariantResult> {
    const emptyHistorical: HistoricalReviewContext = {
      accepted: [],
      rejected: [],
      partiallyUseful: []
    };

    let historicalContext: HistoricalReviewContext = emptyHistorical;
    let suppressedPatterns: ReturnType<RetrievalSuppressionService["buildSuppressedPatterns"]> = [];

    if (params.variant === "heuristic") {
      historicalContext = await this.retrievalService.getHistoricalContextForRepo({
        owner: params.owner,
        repo: params.repo,
        excludePullRequestId: params.excludePullRequestId,
        currentContext: {
          ...params.reviewContext,
          reviewableFiles: params.reviewContext.reviewableFiles.map((f) => ({
            ...f,
            patch: undefined
          }))
        }
      });
    }

    if (params.variant === "hybrid" || params.variant === "hybrid_with_suppression") {
      historicalContext = await this.retrievalService.getHistoricalContextForRepo({
        owner: params.owner,
        repo: params.repo,
        excludePullRequestId: params.excludePullRequestId,
        currentContext: params.reviewContext
      });
    }

    if (params.variant === "hybrid_with_suppression") {
      suppressedPatterns = this.suppressionService.buildSuppressedPatterns(historicalContext);
    }

    const llmResult = await this.reviewLlmService.runReview({
      context: params.reviewContext,
      historicalContext: params.variant === "baseline" ? undefined : historicalContext,
      suppressedPatterns: params.variant === "hybrid_with_suppression" ? suppressedPatterns : undefined
    });

    const filterResult =
      params.variant === "hybrid_with_suppression"
        ? this.reviewFilterService.filterSuppressedFindings(llmResult, suppressedPatterns)
        : {
            filteredReview: llmResult,
            suppressedFindings: []
          };

    return {
      variant: params.variant,
      summary: filterResult.filteredReview.summary,
      findingsCount: filterResult.filteredReview.findings.length,
      findings: filterResult.filteredReview.findings,
      suppressedFindingsCount: filterResult.suppressedFindings.length,
      suppressedFindings: filterResult.suppressedFindings,
      historicalSignals: {
        accepted: historicalContext.accepted.length,
        rejected: historicalContext.rejected.length,
        partiallyUseful: historicalContext.partiallyUseful.length
      },
      wouldPublishComment: filterResult.filteredReview.findings.length > 0
    };
  }
}