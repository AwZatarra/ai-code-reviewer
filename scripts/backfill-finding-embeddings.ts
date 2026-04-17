import { prisma } from "../src/modules/db/prisma.js";
import { VectorRetrievalService } from "../src/modules/retrieval/vector-retrieval.service.js";

type FindingForBackfill = {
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
        owner: string;
        name: string;
      };
    };
  };
};

async function main() {
  const vectorRetrievalService = new VectorRetrievalService();

  const findingsRaw = await prisma.reviewFinding.findMany({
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

  const findings = findingsRaw as unknown as FindingForBackfill[];

  const candidates = findings.filter((finding: FindingForBackfill) => finding.feedback.length > 0);

  console.log(`[BACKFILL] Findings with feedback: ${candidates.length}`);

  let processed = 0;
  let skipped = 0;
  let failed = 0;

  for (const finding of candidates) {
    const latestFeedback = finding.feedback[0];

    if (!latestFeedback) {
      skipped += 1;
      continue;
    }

    try {
      await vectorRetrievalService.upsertFindingEmbedding({
        findingId: finding.id,
        reviewId: finding.reviewId,
        repositoryFullName: finding.review.pullRequest.repository.fullName,
        owner: finding.review.pullRequest.repository.owner,
        repo: finding.review.pullRequest.repository.name,
        pullRequestNumber: finding.review.pullRequest.externalNumber,
        verdict: latestFeedback.verdict,
        file: finding.file,
        type: finding.type,
        severity: finding.severity,
        title: finding.title,
        explanation: finding.explanation,
        suggestion: finding.suggestion,
        reason: latestFeedback.reason
      });

      processed += 1;
      console.log(
        `[BACKFILL] OK findingId=${finding.id} repo=${finding.review.pullRequest.repository.fullName}`
      );
    } catch (error: unknown) {
      failed += 1;
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error(`[BACKFILL] FAIL findingId=${finding.id} error=${message}`);
    }
  }

  console.log(
    `[BACKFILL] Done processed=${processed} skipped=${skipped} failed=${failed}`
  );
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown fatal error";
    console.error(`[BACKFILL] Fatal error: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });