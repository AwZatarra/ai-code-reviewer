import type { ReviewFindingOutput } from "../llm/review.schema.js";

export type EvaluationVariant =
  | "baseline"
  | "heuristic"
  | "hybrid"
  | "hybrid_with_suppression";

export interface EvaluationVariantResult {
  variant: EvaluationVariant;
  summary: string;
  findingsCount: number;
  findings: ReviewFindingOutput[];
  suppressedFindingsCount: number;
  suppressedFindings: Array<{
    finding: ReviewFindingOutput;
    matchedPattern: {
      file: string;
      type: string;
      title: string;
      reason: string;
      supportingFindingIds: string[];
    };
  }>;
  historicalSignals: {
    accepted: number;
    rejected: number;
    partiallyUseful: number;
  };
  wouldPublishComment: boolean;
}

export interface EvaluationReport {
  repoFullName: string;
  pullRequestNumber: number;
  variants: EvaluationVariantResult[];
}