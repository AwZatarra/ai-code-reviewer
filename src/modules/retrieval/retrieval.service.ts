import { env } from "../../config/env.js";
import { ReviewRepository } from "../review/review.repository.js";
import type { PullRequestReviewContext } from "../review/review-context.types.js";
import { VectorRetrievalService } from "./vector-retrieval.service.js";
import { RetrievalRankingService } from "./retrieval-ranking.service.js";
import { RetrievalHybridRankingService } from "./retrieval-hybrid-ranking.service.js";
import type {
  HistoricalReviewContext,
  RetrievedHistoricalFinding,
  RetrievalVerdict
} from "./retrieval.types.js";

export class RetrievalService {
  private readonly rankingService = new RetrievalRankingService();
  private readonly hybridRankingService = new RetrievalHybridRankingService();
  private readonly vectorRetrievalService = new VectorRetrievalService();

  constructor(private readonly reviewRepository: ReviewRepository) {}

  async getHistoricalContextForRepo(params: {
    owner: string;
    repo: string;
    excludePullRequestId?: string;
    currentContext?: PullRequestReviewContext;
  }): Promise<HistoricalReviewContext> {
    if (!env.RETRIEVAL_ENABLED) {
      return {
        accepted: [],
        rejected: [],
        partiallyUseful: []
      };
    }

    const findings = await this.reviewRepository.getFeedbackMetrics(params.owner, params.repo);

    const acceptedRaw: RetrievedHistoricalFinding[] = [];
    const rejectedRaw: RetrievedHistoricalFinding[] = [];
    const partiallyUsefulRaw: RetrievedHistoricalFinding[] = [];

    for (const finding of findings) {
      if (params.excludePullRequestId && finding.review.pullRequestId === params.excludePullRequestId) {
        continue;
      }

      const latestFeedback = finding.feedback[0];
      if (!latestFeedback) {
        continue;
      }

      const normalized: RetrievedHistoricalFinding = {
        findingId: finding.id,
        reviewId: finding.reviewId,
        repoFullName: finding.review.pullRequest.repository.fullName,
        pullRequestNumber: finding.review.pullRequest.externalNumber,
        type: finding.type,
        severity: finding.severity,
        confidence: finding.confidence,
        file: finding.file,
        line: finding.line,
        title: finding.title,
        explanation: finding.explanation,
        suggestion: finding.suggestion,
        latestVerdict: latestFeedback.verdict as RetrievalVerdict,
        latestReason: latestFeedback.reason,
        feedbackCreatedAt: latestFeedback.createdAt.toISOString()
      };

      if (normalized.latestVerdict === "accepted") {
        acceptedRaw.push(normalized);
        continue;
      }

      if (normalized.latestVerdict === "rejected") {
        rejectedRaw.push(normalized);
        continue;
      }

      partiallyUsefulRaw.push(normalized);
    }

    let vectorResults: RetrievedHistoricalFinding[] = [];
    if (params.currentContext && env.VECTOR_RETRIEVAL_ENABLED) {
      vectorResults = await this.vectorRetrievalService.searchSimilarHistoricalFindings({
        owner: params.owner,
        repo: params.repo,
        repoFullName: params.currentContext.repoFullName,
        title: params.currentContext.title,
        description: params.currentContext.description,
        files: params.currentContext.reviewableFiles.map((f) => ({
          filePath: f.filePath,
          patch: f.patch,
          symbols: f.symbols
        }))
      });
    }

    const mergeUnique = (base: RetrievedHistoricalFinding[], extra: RetrievedHistoricalFinding[]) => {
      const map = new Map<string, RetrievedHistoricalFinding>();
      for (const item of [...base, ...extra]) {
        const existing = map.get(item.findingId);
        if (!existing) {
          map.set(item.findingId, item);
          continue;
        }

        map.set(item.findingId, {
          ...existing,
          ...item,
          relevanceReasons: [
            ...new Set([...(existing.relevanceReasons ?? []), ...(item.relevanceReasons ?? [])])
          ],
          heuristicScore: Math.max(existing.heuristicScore ?? 0, item.heuristicScore ?? 0),
          vectorScore: Math.max(existing.vectorScore ?? 0, item.vectorScore ?? item.relevanceScore ?? 0)
        });
      }
      return [...map.values()];
    };

    const vectorAccepted = vectorResults
      .filter((f: RetrievedHistoricalFinding) => f.latestVerdict === "accepted")
      .map((f: RetrievedHistoricalFinding) => ({
        ...f,
        vectorScore: f.relevanceScore ?? 0
      }));

    const vectorRejected = vectorResults
      .filter((f: RetrievedHistoricalFinding) => f.latestVerdict === "rejected")
      .map((f: RetrievedHistoricalFinding) => ({
        ...f,
        vectorScore: f.relevanceScore ?? 0
      }));

    const vectorPartial = vectorResults
      .filter((f: RetrievedHistoricalFinding) => f.latestVerdict === "partially_useful")
      .map((f: RetrievedHistoricalFinding) => ({
        ...f,
        vectorScore: f.relevanceScore ?? 0
      }));

    const acceptedMerged = mergeUnique(acceptedRaw, vectorAccepted);
    const rejectedMerged = mergeUnique(rejectedRaw, vectorRejected);
    const partialMerged = mergeUnique(partiallyUsefulRaw, vectorPartial);

    const acceptedHeuristic = params.currentContext
      ? this.rankingService.rankFindings(params.currentContext, acceptedMerged)
      : acceptedMerged;

    const rejectedHeuristic = params.currentContext
      ? this.rankingService.rankFindings(params.currentContext, rejectedMerged)
      : rejectedMerged;

    const partialHeuristic = params.currentContext
      ? this.rankingService.rankFindings(params.currentContext, partialMerged)
      : partialMerged;

    const acceptedRanked = this.hybridRankingService.rank(acceptedHeuristic);
    const rejectedRanked = this.hybridRankingService.rank(rejectedHeuristic);
    const partiallyUsefulRanked = this.hybridRankingService.rank(partialHeuristic);

    return {
      accepted: acceptedRanked.slice(0, env.RETRIEVAL_ACCEPTED_LIMIT),
      rejected: rejectedRanked.slice(0, env.RETRIEVAL_REJECTED_LIMIT),
      partiallyUseful: partiallyUsefulRanked.slice(0, env.RETRIEVAL_PARTIAL_LIMIT)
    };
  }
}