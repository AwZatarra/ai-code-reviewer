import type { FastifyPluginAsync } from "fastify";
import { EvaluationService } from "../modules/evaluation/evaluation.service.js";

export const evaluationRoutes: FastifyPluginAsync = async (app) => {
  const evaluationService = new EvaluationService();

  app.get("/evaluation/:owner/:repo/:pullNumber", async (request, reply) => {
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

    const report = await evaluationService.evaluatePullRequest({
      owner: params.owner,
      repo: params.repo,
      pullNumber
    });

    return reply.send({
      ok: true,
      data: report
    });
  });
};