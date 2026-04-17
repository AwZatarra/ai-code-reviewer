import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { prisma } from "../db/prisma.js";
import { EmbeddingService } from "../embeddings/embedding.service.js";
import type { RetrievedHistoricalFinding } from "./retrieval.types.js";

type VectorSearchRow = {
  findingId: string;
  reviewId: string;
  repositoryFullName: string;
  owner: string;
  repo: string;
  pullRequestNumber: number;
  verdict: string;
  sourceText: string;
  similarity: number;
};

type FindingWithContext = {
  id: string;
  reviewId: string;
  type: string;
  severity: string;
  confidence: number;
  file: string;
  line: number | null;
  title: string;
  explanation: string;
  suggestion: string;
  feedback: Array<{
    verdict: string;
    reason: string | null;
    createdAt: Date;
  }>;
  review: {
    pullRequest: {
      externalNumber: number;
      repository: {
        fullName: string;
      };
    };
  };
};

export class VectorRetrievalService {
  private readonly embeddingService = new EmbeddingService();

  async upsertFindingEmbedding(params: {
    findingId: string;
    reviewId: string;
    repositoryFullName: string;
    owner: string;
    repo: string;
    pullRequestNumber: number;
    verdict: string;
    file: string;
    type: string;
    severity: string;
    title: string;
    explanation: string;
    suggestion: string;
    reason?: string | null;
  }) {
    if (!env.VECTOR_RETRIEVAL_ENABLED) {
      return;
    }

    const sourceText = this.embeddingService.buildFindingSourceText({
      file: params.file,
      type: params.type,
      severity: params.severity,
      title: params.title,
      explanation: params.explanation,
      suggestion: params.suggestion,
      verdict: params.verdict,
      reason: params.reason
    });

    const embedding = await this.embeddingService.embedText(sourceText);
    const vectorLiteral = `[${embedding.vector.join(",")}]`;

    await prisma.$executeRawUnsafe(
      `
      INSERT INTO "FindingEmbedding" (
        id,
        "findingId",
        "reviewId",
        "repositoryFullName",
        "owner",
        "repo",
        "pullRequestNumber",
        "verdict",
        "sourceText",
        embedding
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::vector)
      ON CONFLICT ("findingId")
      DO UPDATE SET
        "reviewId" = EXCLUDED."reviewId",
        "repositoryFullName" = EXCLUDED."repositoryFullName",
        "owner" = EXCLUDED."owner",
        "repo" = EXCLUDED."repo",
        "pullRequestNumber" = EXCLUDED."pullRequestNumber",
        "verdict" = EXCLUDED."verdict",
        "sourceText" = EXCLUDED."sourceText",
        embedding = EXCLUDED.embedding
      `,
      crypto.randomUUID(),
      params.findingId,
      params.reviewId,
      params.repositoryFullName,
      params.owner,
      params.repo,
      params.pullRequestNumber,
      params.verdict,
      sourceText,
      vectorLiteral
    );
  }

  async searchSimilarHistoricalFindings(params: {
    owner: string;
    repo: string;
    repoFullName: string;
    title: string;
    description: string | null;
    files: Array<{
      filePath: string;
      patch?: string;
      symbols: Array<{ name: string; type: string }>;
    }>;
    excludePullRequestNumber?: number;
  }): Promise<RetrievedHistoricalFinding[]> {
    if (!env.VECTOR_RETRIEVAL_ENABLED) {
      return [];
    }

    const queryText = this.embeddingService.buildCurrentReviewQueryText({
      repoFullName: params.repoFullName,
      title: params.title,
      description: params.description,
      files: params.files
    });

    const embedding = await this.embeddingService.embedText(queryText);
    const vectorLiteral = `[${embedding.vector.join(",")}]`;

    const rows = await prisma.$queryRawUnsafe<VectorSearchRow[]>(
      `
      SELECT
        fe."findingId" as "findingId",
        fe."reviewId" as "reviewId",
        fe."repositoryFullName" as "repositoryFullName",
        fe."owner" as "owner",
        fe."repo" as "repo",
        fe."pullRequestNumber" as "pullRequestNumber",
        fe."verdict" as "verdict",
        fe."sourceText" as "sourceText",
        1 - (fe.embedding <=> $1::vector) as similarity
      FROM "FindingEmbedding" fe
      WHERE fe."owner" = $2
        AND fe."repo" = $3
        AND ($4::int IS NULL OR fe."pullRequestNumber" <> $4::int)
      ORDER BY fe.embedding <=> $1::vector
      LIMIT $5
      `,
      vectorLiteral,
      params.owner,
      params.repo,
      params.excludePullRequestNumber ?? null,
      env.VECTOR_RETRIEVAL_LIMIT
    );

    if (rows.length === 0) {
      return [];
    }

    const findingIds = rows.map((row: VectorSearchRow) => row.findingId);

    const findingsRaw = await prisma.reviewFinding.findMany({
      where: {
        id: { in: findingIds }
      },
      include: {
        review: {
          include: {
            pullRequest: {
              include: {
                repository: true
              }
            }
          }
        },
        feedback: {
          orderBy: {
            createdAt: "desc"
          }
        }
      }
    });

    const findings = findingsRaw as unknown as FindingWithContext[];
    const findingsMap = new Map<string, FindingWithContext>(
      findings.map((f: FindingWithContext) => [f.id, f])
    );

    const mappedResults: Array<RetrievedHistoricalFinding | null> = rows.map(
      (row: VectorSearchRow) => {
        const finding = findingsMap.get(row.findingId);
        if (!finding) {
          return null;
        }

        const latestFeedback = finding.feedback[0];
        if (!latestFeedback) {
          return null;
        }

        const result: RetrievedHistoricalFinding = {
          findingId: finding.id,
          reviewId: finding.reviewId,
          repoFullName: finding.review.pullRequest.repository.fullName,
          pullRequestNumber: finding.review.pullRequest.externalNumber,
          type: finding.type,
          severity: finding.severity,
          confidence: finding.confidence,
          file: finding.file,
          line: finding.line,
          title: finding.title,
          explanation: finding.explanation,
          suggestion: finding.suggestion,
          latestVerdict: latestFeedback.verdict as
            | "accepted"
            | "rejected"
            | "partially_useful",
          latestReason: latestFeedback.reason,
          feedbackCreatedAt: latestFeedback.createdAt.toISOString(),
          relevanceScore: Number(row.similarity.toFixed(4)),
          relevanceReasons: ["vector_similarity"]
        };

        return result;
      }
    );

    return mappedResults.filter(
      (item: RetrievedHistoricalFinding | null): item is RetrievedHistoricalFinding =>
        item !== null
    );
  }
}