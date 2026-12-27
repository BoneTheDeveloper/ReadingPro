import { z } from "zod";
import { PartOfSpeech } from "@/shared/enums";
import { caseId } from "../../../lib/cases";

export const caseSchema = z.object({
  id: caseId,
  word: z.string().min(1),
  context: z.string().min(1),
  expect: z.object({
    // The meaning must contain one of these.
    translations: z.array(z.string().min(1)).min(1),
    lemma: z.string().min(1),
    partOfSpeech: z.enum(PartOfSpeech),
  }),
});
export type TranslateCase = z.infer<typeof caseSchema>;
