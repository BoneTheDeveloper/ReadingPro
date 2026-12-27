import { z } from "zod";
import { questionGenerationOptionsSchema } from "@/shared/studio/generation-options";
import { caseId, sharedPassage } from "../../../lib/cases";

export const caseSchema = z.object({
  id: caseId,
  note: z.string(),
  passage: sharedPassage,
  options: questionGenerationOptionsSchema.strict(),
});
export type QuestionCase = z.infer<typeof caseSchema>;
