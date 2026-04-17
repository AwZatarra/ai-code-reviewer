export type RetrievalVerdict = "accepted" | "rejected" | "partially_useful";

export interface RetrievedHistoricalFinding {
  findingId: string;
  reviewId: string;
  repoFullName: string;
  pullRequestNumber: number;
  type: string;
  severity: string;
  confidence: number;
  file: string;
  line: number | null;
  title: string;
  explanation: string;
  suggestion: string;
  latestVerdict: RetrievalVerdict;
  latestReason: string | null;
  feedbackCreatedAt: string;
  relevanceScore?: number;
  relevanceReasons?: string[];
  heuristicScore?: number;
  vectorScore?: number;
  verdictWeight?: number;
  recencyScore?: number;
  hybridScore?: number;
}

export interface HistoricalReviewContext {
  accepted: RetrievedHistoricalFinding[];
  rejected: RetrievedHistoricalFinding[];
  partiallyUseful: RetrievedHistoricalFinding[];
}

export interface SuppressedPattern {
  file: string;
  type: string;
  title: string;
  reason: string;
  supportingFindingIds: string[];
}