import { buildApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./shared/logger.js";

async function main() {
  const app = await buildApp();

  try {
    await app.listen({
      port: env.PORT,
      host: env.HOST
    });

    logger.info("Server started", {
      port: env.PORT,
      host: env.HOST,
      env: env.NODE_ENV
    });
  } catch (error) {
    logger.error("Failed to start server", error);
    process.exit(1);
  }
}

void main();