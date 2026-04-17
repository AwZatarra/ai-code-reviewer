import type { FastifyPluginAsync } from "fastify";
import { env } from "../config/env.js";
import { GithubClient } from "../modules/github/github.client.js";
import { GithubService } from "../modules/github/github.service.js";
import type { GithubPullRequestWebhookPayload } from "../modules/github/github.types.js";
import { ReviewOrchestratorService } from "../modules/review/review-orchestrator.service.js";
import { ReviewRepository } from "../modules/review/review.repository.js";
import { AppError } from "../shared/errors/app-error.js";
import { logger } from "../shared/logger.js";
import { computeGithubSignature, safeCompareSignatures } from "../shared/utils/crypto.js";

const REVIEWABLE_ACTIONS = new Set(["opened", "synchronize", "reopened", "edited"]);
const AUTO_RUN_ACTIONS = new Set(["opened", "synchronize", "reopened"]);

export const webhookRoutes: FastifyPluginAsync = async (app) => {
  const githubClient = new GithubClient();
  const githubService = new GithubService(githubClient);
  const reviewRepository = new ReviewRepository();
  const reviewOrchestrator = new ReviewOrchestratorService();

  app.post("/webhooks/github", async (request, reply) => {
    const signatureHeader = request.headers["x-hub-signature-256"];
    const eventHeader = request.headers["x-github-event"];
    const deliveryId = request.headers["x-github-delivery"];

    if (typeof signatureHeader !== "string" || !signatureHeader) {
      throw new AppError({
        message: "Missing X-Hub-Signature-256 header",
        statusCode: 401,
        code: "MISSING_GITHUB_SIGNATURE"
      });
    }

    if (typeof eventHeader !== "string" || !eventHeader) {
      throw new AppError({
        message: "Missing X-GitHub-Event header",
        statusCode: 400,
        code: "MISSING_GITHUB_EVENT"
      });
    }

    if (typeof deliveryId !== "string" || !deliveryId) {
      throw new AppError({
        message: "Missing X-GitHub-Delivery header",
        statusCode: 400,
        code: "MISSING_GITHUB_DELIVERY_ID"
      });
    }

    const rawBody = request.rawBody;

    if (!rawBody) {
      throw new AppError({
        message: "Raw body not available for signature validation",
        statusCode: 500,
        code: "RAW_BODY_NOT_AVAILABLE"
      });
    }

    const expectedSignature = computeGithubSignature(env.GITHUB_WEBHOOK_SECRET, rawBody);
    const isValidSignature = safeCompareSignatures(expectedSignature, signatureHeader);

    if (!isValidSignature) {
      throw new AppError({
        message: "Invalid GitHub webhook signature",
        statusCode: 401,
        code: "INVALID_GITHUB_SIGNATURE"
      });
    }

    if (eventHeader === "ping") {
      await reviewRepository.createWebhookDelivery({
        provider: "github",
        deliveryId,
        eventType: eventHeader,
        action: null,
        payloadJson: request.body,
        signatureValid: true,
        processingStatus: "ignored"
      });

      return reply.send({
        ok: true,
        message: "GitHub webhook ping received"
      });
    }

    if (eventHeader !== "pull_request") {
      await reviewRepository.createWebhookDelivery({
        provider: "github",
        deliveryId,
        eventType: eventHeader,
        action: null,
        payloadJson: request.body,
        signatureValid: true,
        processingStatus: "ignored"
      });

      return reply.send({
        ok: true,
        ignored: true,
        reason: `Unsupported event: ${eventHeader}`
      });
    }

    const payload = request.body as GithubPullRequestWebhookPayload;

    if (!REVIEWABLE_ACTIONS.has(payload.action)) {
      await reviewRepository.createWebhookDelivery({
        provider: "github",
        deliveryId,
        eventType: eventHeader,
        action: payload.action,
        payloadJson: payload,
        signatureValid: true,
        processingStatus: "ignored"
      });

      return reply.send({
        ok: true,
        ignored: true,
        reason: `Unsupported pull_request action: ${payload.action}`
      });
    }

    await reviewRepository.createWebhookDelivery({
      provider: "github",
      deliveryId,
      eventType: eventHeader,
      action: payload.action,
      payloadJson: payload,
      signatureValid: true,
      processingStatus: "received"
    });

    try {
      logger.info("Received GitHub pull_request webhook", {
        deliveryId,
        action: payload.action,
        repo: payload.repository.full_name,
        pullRequestNumber: payload.pull_request.number
      });

      const prContext = await githubService.buildPullRequestContextFromWebhook(payload);

      const repositoryRecord = await reviewRepository.upsertRepository({
        provider: "github",
        owner: prContext.owner,
        name: prContext.repo,
        fullName: prContext.repoFullName
      });

      const pullRequestRecord = await reviewRepository.upsertPullRequest({
        repositoryId: repositoryRecord.id,
        externalNumber: prContext.pullRequestNumber,
        title: prContext.title,
        description: prContext.body,
        state: prContext.prDetails.state,
        htmlUrl: prContext.htmlUrl,
        diffUrl: prContext.diffUrl,
        baseRef: prContext.prDetails.base.ref,
        baseSha: prContext.prDetails.base.sha,
        headRef: prContext.prDetails.head.ref,
        headSha: prContext.prDetails.head.sha,
        changedFilesCount: prContext.changedFiles.length,
        changedFilesJson: prContext.changedFiles
      });

      let automationResult: unknown = null;

      if (AUTO_RUN_ACTIONS.has(payload.action)) {
        automationResult = await reviewOrchestrator.runFromWebhook({
          pullRequestId: pullRequestRecord.id,
          owner: prContext.owner,
          repo: prContext.repo,
          pullNumber: prContext.pullRequestNumber
        });
      } else {
        await reviewRepository.updatePullRequestPipelineStatus({
          pullRequestId: pullRequestRecord.id,
          latestReviewStatus: "skipped_action_not_auto_run",
          latestPublishStatus: "skipped_action_not_auto_run",
          latestReviewError: null,
          latestPublishError: null
        });

        automationResult = {
          reviewStatus: "skipped_action_not_auto_run",
          publishStatus: "skipped_action_not_auto_run"
        };
      }

      await reviewRepository.updateWebhookDeliveryStatus({
        provider: "github",
        deliveryId,
        processingStatus: "persisted",
        pullRequestId: pullRequestRecord.id
      });

      return reply.send({
        ok: true,
        message: "Webhook processed and persisted",
        data: {
          deliveryId,
          action: payload.action,
          repo: prContext.repoFullName,
          pullRequestNumber: prContext.pullRequestNumber,
          title: prContext.title,
          body: prContext.body,
          htmlUrl: prContext.htmlUrl,
          diffUrl: prContext.diffUrl,
          changedFilesCount: prContext.changedFiles.length,
          changedFiles: prContext.changedFiles.map((file) => ({
            filename: file.filename,
            status: file.status,
            additions: file.additions,
            deletions: file.deletions,
            changes: file.changes,
            hasPatch: Boolean(file.patch)
          })),
          automationResult
        }
      });
    } catch (error: unknown) {
      const typedError = error instanceof Error ? error : new Error("Unknown webhook processing error");

      await reviewRepository.updateWebhookDeliveryStatus({
        provider: "github",
        deliveryId,
        processingStatus: "failed",
        processingError: typedError.message
      });

      throw error;
    }
  });
};