import type { ReviewFindingOutput, ReviewOutput } from "../llm/review.schema.js";
import type { SuppressedPattern } from "../retrieval/retrieval.types.js";

export interface FilteredReviewResult {
  filteredReview: ReviewOutput;
  suppressedFindings: Array<{
    finding: ReviewFindingOutput;
    matchedPattern: SuppressedPattern;
  }>;
}

export class ReviewFilterService {
  filterSuppressedFindings(
    review: ReviewOutput,
    suppressedPatterns: SuppressedPattern[]
  ): FilteredReviewResult {
    if (suppressedPatterns.length === 0 || review.findings.length === 0) {
      return {
        filteredReview: review,
        suppressedFindings: []
      };
    }

    const keptFindings: ReviewFindingOutput[] = [];
    const suppressedFindings: Array<{
      finding: ReviewFindingOutput;
      matchedPattern: SuppressedPattern;
    }> = [];

    for (const finding of review.findings) {
      const matchedPattern = this.findMatchingSuppressionPattern(finding, suppressedPatterns);

      if (matchedPattern) {
        suppressedFindings.push({
          finding,
          matchedPattern
        });
        continue;
      }

      keptFindings.push(finding);
    }

    const filteredSummary =
      keptFindings.length === 0
        ? "No actionable findings remained after applying historical suppression rules."
        : review.summary;

    return {
      filteredReview: {
        summary: filteredSummary,
        findings: keptFindings
      },
      suppressedFindings
    };
  }

  private findMatchingSuppressionPattern(
    finding: ReviewFindingOutput,
    patterns: SuppressedPattern[]
  ): SuppressedPattern | null {
    const normalizedTitle = this.normalize(finding.title);

    for (const pattern of patterns) {
      if (pattern.file !== finding.file) {
        continue;
      }

      if (pattern.type !== finding.type) {
        continue;
      }

      const patternTitle = this.normalize(pattern.title);

      if (normalizedTitle === patternTitle) {
        return pattern;
      }

      if (
        normalizedTitle.includes(patternTitle) ||
        patternTitle.includes(normalizedTitle)
      ) {
        return pattern;
      }
    }

    return null;
  }

  private normalize(value: string): string {
    return value.trim().toLowerCase();
  }
}