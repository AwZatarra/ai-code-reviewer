import type { PullRequestReviewContext } from "../review/review-context.types.js";
import type { HistoricalReviewContext, SuppressedPattern } from "../retrieval/retrieval.types.js";

export function buildReviewSystemPrompt(): string {
  return [
    "You are a senior backend engineer performing code review for a pull request.",
    "Return only high-value findings.",
    "Do not comment on style trivia.",
    "Do not invent bugs without evidence.",
    "Prefer fewer, stronger findings.",
    "Differentiate probable bugs from risks and maintainability concerns.",
    "If confidence is low, reduce confidence score accordingly.",
    "Use only the provided PR context and historical repo signals.",
    "If there are no meaningful findings, return an empty findings array.",
    "Learn from accepted historical findings.",
    "Avoid repeating patterns that were historically rejected or only partially useful for this repository.",
    "If a similar pattern was historically rejected or only partially useful in the same file, do not emit a similar finding unless the current diff provides clearly stronger evidence.",
    "Do not generate shallow maintainability findings for trivial additions unless the evidence is strong and specific."
  ].join(" ");
}

export function buildReviewUserPrompt(
  context: PullRequestReviewContext,
  historicalContext?: HistoricalReviewContext,
  suppressedPatterns?: SuppressedPattern[]
): string {
  const compactContext = {
    repoFullName: context.repoFullName,
    pullRequestNumber: context.pullRequestNumber,
    title: context.title,
    description: context.description,
    baseRef: context.baseRef,
    headRef: context.headRef,
    files: context.reviewableFiles.map((file) => ({
      filePath: file.filePath,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      changes: file.changes,
      patch: file.patch ?? null,
      symbols: file.symbols,
      sourceCode: file.sourceCode
    })),
    skippedFiles: context.skippedFiles
  };

  const historical = historicalContext
    ? {
        accepted: historicalContext.accepted.map((item) => ({
          pullRequestNumber: item.pullRequestNumber,
          file: item.file,
          type: item.type,
          severity: item.severity,
          title: item.title,
          explanation: item.explanation,
          suggestion: item.suggestion,
          latestReason: item.latestReason,
          relevanceScore: item.relevanceScore ?? 0,
          relevanceReasons: item.relevanceReasons ?? []
        })),
        rejected: historicalContext.rejected.map((item) => ({
          pullRequestNumber: item.pullRequestNumber,
          file: item.file,
          type: item.type,
          severity: item.severity,
          title: item.title,
          explanation: item.explanation,
          suggestion: item.suggestion,
          latestReason: item.latestReason,
          relevanceScore: item.relevanceScore ?? 0,
          relevanceReasons: item.relevanceReasons ?? []
        })),
        partiallyUseful: historicalContext.partiallyUseful.map((item) => ({
          pullRequestNumber: item.pullRequestNumber,
          file: item.file,
          type: item.type,
          severity: item.severity,
          title: item.title,
          explanation: item.explanation,
          suggestion: item.suggestion,
          latestReason: item.latestReason,
          relevanceScore: item.relevanceScore ?? 0,
          relevanceReasons: item.relevanceReasons ?? []
        }))
      }
    : {
        accepted: [],
        rejected: [],
        partiallyUseful: []
      };

  const suppression = (suppressedPatterns ?? []).map((pattern) => ({
    file: pattern.file,
    type: pattern.type,
    title: pattern.title,
    reason: pattern.reason,
    supportingFindingIds: pattern.supportingFindingIds
  }));

  return [
    "Review this pull request and produce structured findings.",
    "Prioritize actionable issues with engineering value.",
    "Rules:",
    "- No trivial comments.",
    "- No duplicate findings.",
    "- No unsupported speculation.",
    "- Use file and approximate line when possible.",
    "- Keep summary concise.",
    "- Prefer patterns historically accepted in this repository.",
    "- Avoid patterns historically rejected or only partially useful in this repository unless current evidence is clearly stronger.",
    "- If a suppression pattern matches the same file and same concern, default to NOT emitting that finding.",
    "",
    "CURRENT_PR_CONTEXT",
    JSON.stringify(compactContext, null, 2),
    "",
    "HISTORICAL_REPO_SIGNALS",
    JSON.stringify(historical, null, 2),
    "",
    "SUPPRESSED_PATTERNS",
    JSON.stringify(suppression, null, 2)
  ].join("\n");
}