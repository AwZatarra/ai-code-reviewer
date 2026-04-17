import type { FastifyPluginAsync } from "fastify";
import { ReviewRepository } from "../modules/review/review.repository.js";

type FeedbackVerdict = "accepted" | "rejected" | "partially_useful";

type TypeCounter = Record<string, number>;
type VerdictCounter = Record<FeedbackVerdict, number>;
type SeverityCounter = Record<string, number>;

function round(value: number): number {
  return Number(value.toFixed(4));
}

export const metricsRoutes: FastifyPluginAsync = async (app) => {
  const reviewRepository = new ReviewRepository();

  app.get("/metrics/feedback", async (_request, reply) => {
    const findings = await reviewRepository.getFeedbackMetrics();

    const latestFeedbackFindings = findings.filter(
      (finding: typeof findings[number]) => finding.feedback.length > 0
    );

    const verdictCounts: VerdictCounter = {
      accepted: 0,
      rejected: 0,
      partially_useful: 0
    };

    const typeCounts: TypeCounter = {};
    const severityCounts: SeverityCounter = {};
    const repoCounts: TypeCounter = {};

    for (const finding of latestFeedbackFindings) {
      const latestFeedback = finding.feedback[0];
      if (!latestFeedback) continue;

      const verdict = latestFeedback.verdict as FeedbackVerdict;
      verdictCounts[verdict] += 1;

      typeCounts[finding.type] = (typeCounts[finding.type] ?? 0) + 1;
      severityCounts[finding.severity] = (severityCounts[finding.severity] ?? 0) + 1;

      const repoFullName = finding.review.pullRequest.repository.fullName;
      repoCounts[repoFullName] = (repoCounts[repoFullName] ?? 0) + 1;
    }

    const totalWithFeedback = latestFeedbackFindings.length;
    const acceptanceRate =
      totalWithFeedback > 0 ? round(verdictCounts.accepted / totalWithFeedback) : 0;
    const rejectionRate =
      totalWithFeedback > 0 ? round(verdictCounts.rejected / totalWithFeedback) : 0;
    const partiallyUsefulRate =
      totalWithFeedback > 0 ? round(verdictCounts.partially_useful / totalWithFeedback) : 0;

    return reply.send({
      ok: true,
      data: {
        scope: "global",
        totalFindings: findings.length,
        totalFindingsWithFeedback: totalWithFeedback,
        verdictCounts,
        acceptanceRate,
        rejectionRate,
        partiallyUsefulRate,
        findingsByType: typeCounts,
        findingsBySeverity: severityCounts,
        feedbackByRepository: repoCounts
      }
    });
  });

  app.get("/metrics/feedback/:owner/:repo", async (request, reply) => {
    const params = request.params as {
      owner: string;
      repo: string;
    };

    const findings = await reviewRepository.getFeedbackMetrics(params.owner, params.repo);

    const latestFeedbackFindings = findings.filter(
      (finding: typeof findings[number]) => finding.feedback.length > 0
    );

    const verdictCounts: VerdictCounter = {
      accepted: 0,
      rejected: 0,
      partially_useful: 0
    };

    const typeCounts: TypeCounter = {};
    const severityCounts: SeverityCounter = {};

    for (const finding of latestFeedbackFindings) {
      const latestFeedback = finding.feedback[0];
      if (!latestFeedback) continue;

      const verdict = latestFeedback.verdict as FeedbackVerdict;
      verdictCounts[verdict] += 1;

      typeCounts[finding.type] = (typeCounts[finding.type] ?? 0) + 1;
      severityCounts[finding.severity] = (severityCounts[finding.severity] ?? 0) + 1;
    }

    const totalWithFeedback = latestFeedbackFindings.length;
    const acceptanceRate =
      totalWithFeedback > 0 ? round(verdictCounts.accepted / totalWithFeedback) : 0;
    const rejectionRate =
      totalWithFeedback > 0 ? round(verdictCounts.rejected / totalWithFeedback) : 0;
    const partiallyUsefulRate =
      totalWithFeedback > 0 ? round(verdictCounts.partially_useful / totalWithFeedback) : 0;

    return reply.send({
      ok: true,
      data: {
        scope: "repository",
        owner: params.owner,
        repo: params.repo,
        totalFindings: findings.length,
        totalFindingsWithFeedback: totalWithFeedback,
        verdictCounts,
        acceptanceRate,
        rejectionRate,
        partiallyUsefulRate,
        findingsByType: typeCounts,
        findingsBySeverity: severityCounts
      }
    });
  });
};