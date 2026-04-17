import { env } from "../../config/env.js";
import { openai } from "./openai.client.js";
import { buildReviewSystemPrompt, buildReviewUserPrompt } from "./review.prompt.js";
import { reviewOutputJsonSchema, type ReviewOutput } from "./review.schema.js";
import type { PullRequestReviewContext } from "../review/review-context.types.js";
import type {
  HistoricalReviewContext,
  SuppressedPattern
} from "../retrieval/retrieval.types.js";
import { AppError } from "../../shared/errors/app-error.js";

export class ReviewLlmService {
  async runReview(params: {
    context: PullRequestReviewContext;
    historicalContext?: HistoricalReviewContext;
    suppressedPatterns?: SuppressedPattern[];
  }): Promise<ReviewOutput> {
    const response = await openai.chat.completions.create({
      model: env.OPENAI_MODEL,
      messages: [
        {
          role: "system",
          content: buildReviewSystemPrompt()
        },
        {
          role: "user",
          content: buildReviewUserPrompt(
            params.context,
            params.historicalContext,
            params.suppressedPatterns
          )
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: reviewOutputJsonSchema
      },
      temperature: 0.2
    });

    const content = response.choices[0]?.message?.content;

    if (!content) {
      throw new AppError({
        message: "OpenAI returned empty review content",
        statusCode: 502,
        code: "OPENAI_EMPTY_RESPONSE"
      });
    }

    try {
      return JSON.parse(content) as ReviewOutput;
    } catch {
      throw new AppError({
        message: "OpenAI returned invalid JSON",
        statusCode: 502,
        code: "OPENAI_INVALID_JSON",
        details: { content }
      });
    }
  }
}