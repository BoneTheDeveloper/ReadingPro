import { z } from "zod";
import { flashcardGenerationOptionsSchema } from "@/shared/studio/generation-options";
import { caseId, sharedPassage } from "../../../lib/cases";

export const caseSchema = z.object({
  id: caseId,
  note: z.string(),
  passage: sharedPassage,
  options: flashcardGenerationOptionsSchema.strict(),
});
export type FlashcardCase = z.infer<typeof caseSchema>;
