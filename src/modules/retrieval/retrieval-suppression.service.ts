import type { HistoricalReviewContext, SuppressedPattern } from "./retrieval.types.js";

export class RetrievalSuppressionService {
  buildSuppressedPatterns(historical: HistoricalReviewContext): SuppressedPattern[] {
    const candidates = [...historical.rejected, ...historical.partiallyUseful];
    const grouped = new Map<string, SuppressedPattern>();

    for (const finding of candidates) {
      const normalizedTitle = this.normalizeTitle(finding.title);
      const key = `${finding.file}::${finding.type}::${normalizedTitle}`;

      const existing = grouped.get(key);

      const reason =
        finding.latestVerdict === "rejected"
          ? "historically_rejected_similar_pattern"
          : "historically_only_partially_useful_similar_pattern";

      if (!existing) {
        grouped.set(key, {
          file: finding.file,
          type: finding.type,
          title: normalizedTitle,
          reason,
          supportingFindingIds: [finding.findingId]
        });
        continue;
      }

      existing.supportingFindingIds.push(finding.findingId);

      if (
        existing.reason !== "historically_rejected_similar_pattern" &&
        reason === "historically_rejected_similar_pattern"
      ) {
        existing.reason = reason;
      }
    }

    return [...grouped.values()].filter((pattern) => pattern.supportingFindingIds.length >= 1);
  }

  private normalizeTitle(title: string): string {
    return title.trim().toLowerCase();
  }
}