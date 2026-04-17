import type { FastifyPluginAsync } from "fastify";
import { ReviewRepository } from "../modules/review/review.repository.js";

type VariantStats = {
  variant: string;
  totalRuns: number;
  totalFindings: number;
  totalSuppressed: number;
  totalWouldPublish: number;
};

function round(value: number): number {
  return Number(value.toFixed(4));
}

export const evaluationMetricsRoutes: FastifyPluginAsync = async (app) => {
  const reviewRepository = new ReviewRepository();

  app.get("/evaluation/metrics", async (_request, reply) => {
    const rows = await reviewRepository.getEvaluationMetrics();
    return reply.send({
      ok: true,
      data: buildMetrics(rows)
    });
  });

  app.get("/evaluation/metrics/:owner/:repo", async (request, reply) => {
    const params = request.params as { owner: string; repo: string };
    const rows = await reviewRepository.getEvaluationMetrics(params.owner, params.repo);
    return reply.send({
      ok: true,
      data: buildMetrics(rows, params.owner, params.repo)
    });
  });
};

function buildMetrics(
  rows: Array<{
    variant: string;
    findingsCount: number;
    suppressedFindingsCount: number;
    wouldPublishComment: boolean;
  }>,
  owner?: string,
  repo?: string
) {
  const byVariant = new Map<string, VariantStats>();

  for (const row of rows) {
    const current = byVariant.get(row.variant) ?? {
      variant: row.variant,
      totalRuns: 0,
      totalFindings: 0,
      totalSuppressed: 0,
      totalWouldPublish: 0
    };

    current.totalRuns += 1;
    current.totalFindings += row.findingsCount;
    current.totalSuppressed += row.suppressedFindingsCount;
    current.totalWouldPublish += row.wouldPublishComment ? 1 : 0;

    byVariant.set(row.variant, current);
  }

  const variants = [...byVariant.values()].map((item) => ({
    variant: item.variant,
    totalRuns: item.totalRuns,
    avgFindings: item.totalRuns > 0 ? round(item.totalFindings / item.totalRuns) : 0,
    avgSuppressedFindings: item.totalRuns > 0 ? round(item.totalSuppressed / item.totalRuns) : 0,
    publishRate: item.totalRuns > 0 ? round(item.totalWouldPublish / item.totalRuns) : 0,
    noiseAvoidanceRate: item.totalRuns > 0 ? round(item.totalSuppressed / item.totalRuns) : 0
  }));

  const winner = [...variants].sort((a, b) => {
    if (a.publishRate !== b.publishRate) {
      return a.publishRate - b.publishRate;
    }

    if (a.avgFindings !== b.avgFindings) {
      return a.avgFindings - b.avgFindings;
    }

    return b.noiseAvoidanceRate - a.noiseAvoidanceRate;
  })[0] ?? null;

  return {
    scope: owner && repo ? "repository" : "global",
    owner: owner ?? null,
    repo: repo ?? null,
    totalVariantRuns: rows.length,
    variants,
    winner
  };
}