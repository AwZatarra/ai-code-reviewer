import { env } from "../../config/env.js";
import { openai } from "../llm/openai.client.js";
import type { EmbeddingResult } from "./embedding.types.js";

export class EmbeddingService {
  async embedText(input: string): Promise<EmbeddingResult> {
    const normalized = input.trim();
    const response = await openai.embeddings.create({
      model: env.EMBEDDING_MODEL,
      input: normalized
    });

    const vector = response.data[0]?.embedding;
    if (!vector) {
      throw new Error("Embedding response did not include a vector");
    }

    return {
      vector,
      model: response.model
    };
  }

  buildFindingSourceText(params: {
    file: string;
    type: string;
    severity: string;
    title: string;
    explanation: string;
    suggestion: string;
    verdict: string;
    reason?: string | null;
  }): string {
    return [
      `file=${params.file}`,
      `type=${params.type}`,
      `severity=${params.severity}`,
      `title=${params.title}`,
      `explanation=${params.explanation}`,
      `suggestion=${params.suggestion}`,
      `verdict=${params.verdict}`,
      `reason=${params.reason ?? ""}`
    ].join("\n");
  }

  buildCurrentReviewQueryText(params: {
    repoFullName: string;
    title: string;
    description: string | null;
    files: Array<{
      filePath: string;
      patch?: string;
      symbols: Array<{ name: string; type: string }>;
    }>;
  }): string {
    return [
      `repo=${params.repoFullName}`,
      `title=${params.title}`,
      `description=${params.description ?? ""}`,
      ...params.files.map((file) =>
        [
          `file=${file.filePath}`,
          `patch=${file.patch ?? ""}`,
          `symbols=${file.symbols.map((s) => `${s.type}:${s.name}`).join(",")}`
        ].join("\n")
      )
    ].join("\n---\n");
  }
}