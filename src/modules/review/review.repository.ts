import { prisma } from "../db/prisma.js";
import { toJsonValue } from "../db/json.js";
import type {
  CreateWebhookDeliveryInput,
  UpsertPullRequestInput,
  UpsertRepositoryInput
} from "../db/db.types.js";
import type { ReviewOutput } from "../llm/review.schema.js";
import type { FindingFeedbackVerdict } from "../feedback/feedback.types.js";

function toPrismaJson(value: unknown) {
  return toJsonValue(value) as never;
}

export class ReviewRepository {
  async upsertRepository(input: UpsertRepositoryInput) {
    return prisma.repository.upsert({
      where: {
        provider_fullName: {
          provider: input.provider,
          fullName: input.fullName
        }
      },
      update: {
        owner: input.owner,
        name: input.name,
        fullName: input.fullName
      },
      create: {
        provider: input.provider,
        owner: input.owner,
        name: input.name,
        fullName: input.fullName
      }
    });
  }

  async upsertPullRequest(input: UpsertPullRequestInput) {
    return prisma.pullRequest.upsert({
      where: {
        repositoryId_externalNumber: {
          repositoryId: input.repositoryId,
          externalNumber: input.externalNumber
        }
      },
      update: {
        title: input.title,
        description: input.description,
        state: input.state,
        htmlUrl: input.htmlUrl,
        diffUrl: input.diffUrl,
        baseRef: input.baseRef,
        baseSha: input.baseSha,
        headRef: input.headRef,
        headSha: input.headSha,
        changedFilesCount: input.changedFilesCount,
        changedFilesJson: toPrismaJson(input.changedFilesJson)
      },
      create: {
        repositoryId: input.repositoryId,
        externalNumber: input.externalNumber,
        title: input.title,
        description: input.description,
        state: input.state,
        htmlUrl: input.htmlUrl,
        diffUrl: input.diffUrl,
        baseRef: input.baseRef,
        baseSha: input.baseSha,
        headRef: input.headRef,
        headSha: input.headSha,
        changedFilesCount: input.changedFilesCount,
        changedFilesJson: toPrismaJson(input.changedFilesJson)
      }
    });
  }

  async updatePullRequestPipelineStatus(params: {
    pullRequestId: string;
    latestReviewStatus?: string | null;
    latestPublishStatus?: string | null;
    latestReviewError?: string | null;
    latestPublishError?: string | null;
  }) {
    return prisma.pullRequest.update({
      where: { id: params.pullRequestId },
      data: {
        latestReviewStatus: params.latestReviewStatus,
        latestPublishStatus: params.latestPublishStatus,
        latestReviewError: params.latestReviewError,
        latestPublishError: params.latestPublishError
      }
    });
  }

  async createWebhookDelivery(input: CreateWebhookDeliveryInput) {
    return prisma.webhookDelivery.create({
      data: {
        provider: input.provider,
        deliveryId: input.deliveryId,
        eventType: input.eventType,
        action: input.action ?? null,
        payloadJson: toPrismaJson(input.payloadJson),
        signatureValid: input.signatureValid,
        processingStatus: input.processingStatus,
        processingError: input.processingError ?? null,
        pullRequestId: input.pullRequestId ?? null
      }
    });
  }

  async updateWebhookDeliveryStatus(params: {
    provider: string;
    deliveryId: string;
    processingStatus: string;
    processingError?: string | null;
    pullRequestId?: string | null;
  }) {
    return prisma.webhookDelivery.update({
      where: {
        provider_deliveryId: {
          provider: params.provider,
          deliveryId: params.deliveryId
        }
      },
      data: {
        processingStatus: params.processingStatus,
        processingError: params.processingError ?? null,
        pullRequestId: params.pullRequestId ?? null
      }
    });
  }

  async getPullRequestByRepoAndNumber(owner: string, repo: string, pullNumber: number) {
    return prisma.pullRequest.findFirst({
      where: {
        externalNumber: pullNumber,
        repository: {
          owner,
          name: repo,
          provider: "github"
        }
      },
      include: {
        repository: true,
        webhookDeliveries: {
          orderBy: {
            createdAt: "desc"
          }
        },
        reviews: {
          include: {
            findings: {
              include: {
                feedback: {
                  orderBy: {
                    createdAt: "desc"
                  }
                }
              }
            },
            comments: {
              orderBy: {
                createdAt: "desc"
              }
            }
          },
          orderBy: {
            createdAt: "desc"
          }
        }
      }
    });
  }

  async createReviewForPullRequest(params: {
    pullRequestId: string;
    provider: string;
    result: ReviewOutput;
  }) {
    return prisma.review.create({
      data: {
        pullRequestId: params.pullRequestId,
        provider: params.provider,
        status: "completed",
        summary: params.result.summary,
        rawResponseJson: toPrismaJson(params.result),
        findings: {
          create: params.result.findings.map((finding: ReviewOutput["findings"][number]) => ({
            type: finding.type,
            severity: finding.severity,
            confidence: finding.confidence,
            file: finding.file,
            line: finding.line,
            title: finding.title,
            explanation: finding.explanation,
            suggestion: finding.suggestion
          }))
        }
      },
      include: {
        findings: true
      }
    });
  }

  async getReviewById(reviewId: string) {
    return prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        pullRequest: {
          include: {
            repository: true
          }
        },
        findings: {
          include: {
            feedback: {
              orderBy: {
                createdAt: "desc"
              }
            }
          }
        },
        comments: {
          orderBy: {
            createdAt: "desc"
          }
        }
      }
    });
  }

  async getLatestPublishedCommentByDedupeHash(reviewId: string, dedupeHash: string) {
    return prisma.reviewComment.findFirst({
      where: {
        reviewId,
        dedupeHash,
        dryRun: false,
        status: "published"
      },
      orderBy: {
        createdAt: "desc"
      }
    });
  }

  async createReviewComment(params: {
    reviewId: string;
    provider: string;
    externalId?: string | null;
    status: string;
    body: string;
    dedupeHash: string;
    dryRun: boolean;
  }) {
    return prisma.reviewComment.create({
      data: {
        reviewId: params.reviewId,
        provider: params.provider,
        externalId: params.externalId ?? null,
        status: params.status,
        body: params.body,
        dedupeHash: params.dedupeHash,
        dryRun: params.dryRun
      }
    });
  }

  async getFindingById(findingId: string) {
    return prisma.reviewFinding.findUnique({
      where: { id: findingId },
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
  }

  async createFindingFeedback(params: {
    findingId: string;
    verdict: FindingFeedbackVerdict;
    reason?: string | null;
  }) {
    return prisma.reviewFindingFeedback.create({
      data: {
        findingId: params.findingId,
        verdict: params.verdict,
        reason: params.reason ?? null
      }
    });
  }

  async getFeedbackForPullRequest(owner: string, repo: string, pullNumber: number) {
    return prisma.pullRequest.findFirst({
      where: {
        externalNumber: pullNumber,
        repository: {
          owner,
          name: repo,
          provider: "github"
        }
      },
      include: {
        repository: true,
        reviews: {
          include: {
            findings: {
              include: {
                feedback: {
                  orderBy: {
                    createdAt: "desc"
                  }
                }
              }
            }
          },
          orderBy: {
            createdAt: "desc"
          }
        }
      }
    });
  }

  async getFeedbackMetrics(owner?: string, repo?: string) {
    return prisma.reviewFinding.findMany({
      where: {
        review: owner && repo
          ? {
              pullRequest: {
                repository: {
                  provider: "github",
                  owner,
                  name: repo
                }
              }
            }
          : undefined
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
      },
      orderBy: {
        createdAt: "desc"
      }
    });
  }

    async getFindingWithContext(findingId: string) {
    return prisma.reviewFinding.findUnique({
      where: { id: findingId },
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
  }

    async createEvaluationRun(params: {
    repositoryId: string;
    pullRequestId?: string | null;
    repoFullName: string;
    pullRequestNumber: number;
    variants: Array<{
      variant: string;
      summary: string;
      findingsCount: number;
      suppressedFindingsCount: number;
      wouldPublishComment: boolean;
      historicalAccepted: number;
      historicalRejected: number;
      historicalPartial: number;
    }>;
  }) {
    return prisma.evaluationRun.create({
      data: {
        repositoryId: params.repositoryId,
        pullRequestId: params.pullRequestId ?? null,
        repoFullName: params.repoFullName,
        pullRequestNumber: params.pullRequestNumber,
        variants: {
          create: params.variants.map((variant) => ({
            variant: variant.variant,
            summary: variant.summary,
            findingsCount: variant.findingsCount,
            suppressedFindingsCount: variant.suppressedFindingsCount,
            wouldPublishComment: variant.wouldPublishComment,
            historicalAccepted: variant.historicalAccepted,
            historicalRejected: variant.historicalRejected,
            historicalPartial: variant.historicalPartial
          }))
        }
      },
      include: {
        variants: true
      }
    });
  }

  async getEvaluationMetrics(owner?: string, repo?: string) {
    return prisma.evaluationVariantRun.findMany({
      where: owner && repo
        ? {
            evaluationRun: {
              repository: {
                provider: "github",
                owner,
                name: repo
              }
            }
          }
        : undefined,
      include: {
        evaluationRun: {
          include: {
            repository: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      }
    });
  }
}