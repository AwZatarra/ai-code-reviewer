import Fastify from "fastify";
import cors from "@fastify/cors";
import sensible from "@fastify/sensible";
import { AppError } from "./shared/errors/app-error.js";
import { logger } from "./shared/logger.js";
import { healthRoutes } from "./routes/health.js";
import { webhookRoutes } from "./routes/webhooks.js";
import { reviewRoutes } from "./routes/reviews.js";
import { feedbackRoutes } from "./routes/feedback.js";
import { metricsRoutes } from "./routes/metrics.js";
import { evaluationRoutes } from "./routes/evaluation.js";
import { evaluationMetricsRoutes } from "./routes/evaluation-metrics.js";

export async function buildApp() {
  const app = Fastify({
    logger: false
  });

  await app.register(cors);
  await app.register(sensible);

  app.addContentTypeParser("application/json", { parseAs: "string" }, (request, body, done) => {
    try {
      const rawBody = typeof body === "string" ? body : body.toString("utf8");
      request.rawBody = rawBody;

      const parsed = rawBody ? JSON.parse(rawBody) : {};
      done(null, parsed);
    } catch (error: unknown) {
      done(error instanceof Error ? error : new Error("Invalid JSON body"), undefined);
    }
  });

  app.register(healthRoutes, { prefix: "/api" });
  app.register(webhookRoutes, { prefix: "/api" });
  app.register(reviewRoutes, { prefix: "/api" });
  app.register(feedbackRoutes, { prefix: "/api" });
  app.register(metricsRoutes, { prefix: "/api" });
  app.register(evaluationRoutes, { prefix: "/api" });
  app.register(evaluationMetricsRoutes, { prefix: "/api" });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      logger.warn(error.message, {
        code: error.code,
        details: error.details
      });

      return reply.status(error.statusCode).send({
        ok: false,
        error: error.code,
        message: error.message,
        details: error.details ?? null
      });
    }

    const unexpectedError =
      error instanceof Error ? error : new Error("Unexpected unknown error");

    logger.error(unexpectedError.message, {
      stack: unexpectedError.stack
    });

    return reply.status(500).send({
      ok: false,
      error: "INTERNAL_SERVER_ERROR",
      message: "Unexpected server error"
    });
  });

  return app;
}