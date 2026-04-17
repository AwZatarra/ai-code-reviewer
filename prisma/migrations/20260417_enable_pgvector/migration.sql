CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS "FindingEmbedding" (
  id TEXT PRIMARY KEY,
  "findingId" TEXT NOT NULL UNIQUE,
  "reviewId" TEXT NOT NULL,
  "repositoryFullName" TEXT NOT NULL,
  "owner" TEXT NOT NULL,
  "repo" TEXT NOT NULL,
  "pullRequestNumber" INTEGER NOT NULL,
  "verdict" TEXT NOT NULL,
  "sourceText" TEXT NOT NULL,
  embedding vector(1536) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FindingEmbedding_findingId_fkey"
    FOREIGN KEY ("findingId") REFERENCES "ReviewFinding"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "FindingEmbedding_repo_idx"
  ON "FindingEmbedding" ("owner", "repo");

CREATE INDEX IF NOT EXISTS "FindingEmbedding_embedding_hnsw_cosine_idx"
  ON "FindingEmbedding"
  USING hnsw (embedding vector_cosine_ops);