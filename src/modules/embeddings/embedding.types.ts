export interface EmbeddingResult {
  vector: number[];
  model: string;
}

export interface FindingEmbeddingRow {
  id: string;
  findingId: string;
  reviewId: string;
  repositoryFullName: string;
  owner: string;
  repo: string;
  pullRequestNumber: number;
  verdict: string;
  sourceText: string;
  similarity: number;
}