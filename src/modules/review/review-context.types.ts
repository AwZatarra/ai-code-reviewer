import type { AstSymbolInfo } from "../ast/ast.types.js";

export interface ReviewableFileContext {
  filePath: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
  symbols: AstSymbolInfo[];
  sourceCode?: string;
}

export interface PullRequestReviewContext {
  repoFullName: string;
  owner: string;
  repo: string;
  pullRequestNumber: number;
  title: string;
  description: string | null;
  htmlUrl: string;
  diffUrl: string;
  baseRef: string;
  baseSha: string;
  headRef: string;
  headSha: string;
  reviewableFiles: ReviewableFileContext[];
  skippedFiles: Array<{
    filePath: string;
    reason: string;
  }>;
}