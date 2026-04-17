import { z } from "zod";

export const findingFeedbackVerdictSchema = z.enum([
  "accepted",
  "rejected",
  "partially_useful"
]);

export const createFindingFeedbackBodySchema = z.object({
  verdict: findingFeedbackVerdictSchema,
  reason: z.string().trim().min(1).max(1000).optional()
});

export type FindingFeedbackVerdict = z.infer<typeof findingFeedbackVerdictSchema>;
export type CreateFindingFeedbackBody = z.infer<typeof createFindingFeedbackBodySchema>;