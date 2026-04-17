export const reviewOutputJsonSchema = {
  name: "ai_code_review_result",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["summary", "findings"],
    properties: {
      summary: {
        type: "string"
      },
      findings: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "type",
            "severity",
            "confidence",
            "file",
            "line",
            "title",
            "explanation",
            "suggestion"
          ],
          properties: {
            type: {
              type: "string",
              enum: ["bug", "architecture", "maintainability", "performance", "security"]
            },
            severity: {
              type: "string",
              enum: ["low", "medium", "high"]
            },
            confidence: {
              type: "number",
              minimum: 0,
              maximum: 1
            },
            file: {
              type: "string"
            },
            line: {
              anyOf: [{ type: "integer" }, { type: "null" }]
            },
            title: {
              type: "string"
            },
            explanation: {
              type: "string"
            },
            suggestion: {
              type: "string"
            }
          }
        }
      }
    }
  },
  strict: true
} as const;

export interface ReviewFindingOutput {
  type: "bug" | "architecture" | "maintainability" | "performance" | "security";
  severity: "low" | "medium" | "high";
  confidence: number;
  file: string;
  line: number | null;
  title: string;
  explanation: string;
  suggestion: string;
}

export interface ReviewOutput {
  summary: string;
  findings: ReviewFindingOutput[];
}