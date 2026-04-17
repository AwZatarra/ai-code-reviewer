import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(3001),
  HOST: z.string().default("0.0.0.0"),

  GITHUB_TOKEN: z.string().min(1, "GITHUB_TOKEN is required"),
  GITHUB_WEBHOOK_SECRET: z.string().min(1, "GITHUB_WEBHOOK_SECRET is required"),
  GITHUB_API_BASE_URL: z.string().url().default("https://api.github.com"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  OPENAI_API_KEY: z.string().min(1, "OPENAI_API_KEY is required"),
  OPENAI_MODEL: z.string().min(1).default("gpt-4o-mini"),

  EMBEDDING_MODEL: z.string().min(1).default("text-embedding-3-small"),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),

  AUTO_REVIEW_ENABLED: z.coerce.boolean().default(true),
  AUTO_PUBLISH_REVIEW_COMMENTS: z.coerce.boolean().default(true),
  AUTO_PUBLISH_EMPTY_REVIEWS: z.coerce.boolean().default(false),

  RETRIEVAL_ENABLED: z.coerce.boolean().default(true),
  RETRIEVAL_MAX_ITEMS: z.coerce.number().int().positive().default(12),
  RETRIEVAL_ACCEPTED_LIMIT: z.coerce.number().int().positive().default(4),
  RETRIEVAL_REJECTED_LIMIT: z.coerce.number().int().positive().default(4),
  RETRIEVAL_PARTIAL_LIMIT: z.coerce.number().int().positive().default(4),

  VECTOR_RETRIEVAL_ENABLED: z.coerce.boolean().default(true),
  VECTOR_RETRIEVAL_LIMIT: z.coerce.number().int().positive().default(5)
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;