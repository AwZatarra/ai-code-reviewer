import type { RetrievedHistoricalFinding } from "./retrieval.types.js";

export class RetrievalHybridRankingService {
  rank(findings: RetrievedHistoricalFinding[]): RetrievedHistoricalFinding[] {
    const ranked = findings.map((finding) => {
      const heuristicScore = finding.heuristicScore ?? 0;
      const vectorScore = finding.vectorScore ?? finding.relevanceScore ?? 0;
      const verdictWeight = this.getVerdictWeight(finding.latestVerdict);
      const recencyScore = this.getRecencyScore(finding.feedbackCreatedAt);

      const hybridScore =
        heuristicScore * 1.0 +
        vectorScore * 10 +
        verdictWeight +
        recencyScore;

      return {
        ...finding,
        vectorScore,
        verdictWeight,
        recencyScore,
        hybridScore,
        relevanceScore: Number(hybridScore.toFixed(4))
      };
    });

    ranked.sort((a, b) => {
      if ((b.hybridScore ?? 0) !== (a.hybridScore ?? 0)) {
        return (b.hybridScore ?? 0) - (a.hybridScore ?? 0);
      }

      return new Date(b.feedbackCreatedAt).getTime() - new Date(a.feedbackCreatedAt).getTime();
    });

    return ranked;
  }

  private getVerdictWeight(verdict: RetrievedHistoricalFinding["latestVerdict"]): number {
    switch (verdict) {
      case "accepted":
        return 5;
      case "partially_useful":
        return 1;
      case "rejected":
        return -4;
      default:
        return 0;
    }
  }

  private getRecencyScore(feedbackCreatedAt: string): number {
    const now = Date.now();
    const ts = new Date(feedbackCreatedAt).getTime();
    const days = Math.max(1, (now - ts) / (1000 * 60 * 60 * 24));

    if (days <= 7) return 2;
    if (days <= 30) return 1;
    return 0;
  }
}