import type { FastifyPluginAsync } from "fastify";
import { createFindingFeedbackBodySchema } from "../modules/feedback/feedback.types.js";
import { ReviewRepository } from "../modules/review/review.repository.js";

export const feedbackRoutes: FastifyPluginAsync = async (app) => {
  const reviewRepository = new ReviewRepository();

  app.post("/findings/:findingId/feedback", async (request, reply) => {
    const params = request.params as { findingId: string };
    const parsedBody = createFindingFeedbackBodySchema.safeParse(request.body);

    if (!parsedBody.success) {
      return reply.status(400).send({
        ok: false,
        error: "INVALID_FEEDBACK_BODY",
        message: "Invalid feedback payload",
        details: parsedBody.error.flatten()
      });
    }

    const finding = await reviewRepository.getFindingById(params.findingId);

    if (!finding) {
      return reply.status(404).send({
        ok: false,
        error: "FINDING_NOT_FOUND",
        message: "Finding not found"
      });
    }

    const feedback = await reviewRepository.createFindingFeedback({
      findingId: finding.id,
      verdict: parsedBody.data.verdict,
      reason: parsedBody.data.reason ?? null
    });

    return reply.send({
      ok: true,
      message: "Feedback stored",
      data: {
        feedbackId: feedback.id,
        findingId: finding.id,
        verdict: feedback.verdict,
        reason: feedback.reason,
        createdAt: feedback.createdAt
      }
    });
  });

  app.get("/reviews/:owner/:repo/:pullNumber/feedback", async (request, reply) => {
    const params = request.params as {
      owner: string;
      repo: string;
      pullNumber: string;
    };

    const pullNumber = Number(params.pullNumber);

    if (!Number.isInteger(pullNumber) || pullNumber <= 0) {
      return reply.status(400).send({
        ok: false,
        error: "INVALID_PULL_NUMBER",
        message: "pullNumber must be a positive integer"
      });
    }

    const pullRequest = await reviewRepository.getFeedbackForPullRequest(
      params.owner,
      params.repo,
      pullNumber
    );

    if (!pullRequest) {
      return reply.status(404).send({
        ok: false,
        error: "PR_NOT_FOUND",
        message: "Pull request not found"
      });
    }

    return reply.send({
      ok: true,
      data: {
        pullRequestId: pullRequest.id,
        repoFullName: pullRequest.repository.fullName,
        pullRequestNumber: pullRequest.externalNumber,
        reviews: pullRequest.reviews.map((review: typeof pullRequest.reviews[number]) => ({
          reviewId: review.id,
          summary: review.summary,
          findings: review.findings.map((finding: typeof review.findings[number]) => ({
            findingId: finding.id,
            type: finding.type,
            severity: finding.severity,
            confidence: finding.confidence,
            file: finding.file,
            line: finding.line,
            title: finding.title,
            feedback: finding.feedback
          }))
        }))
      }
    });
  });
};