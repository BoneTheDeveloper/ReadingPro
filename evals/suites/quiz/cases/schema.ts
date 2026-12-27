import { z } from "zod";
import { PartOfSpeech } from "@/shared/enums";
import { caseId } from "../../../lib/cases";

export const caseSchema = z.object({
  id: caseId,
  note: z.string(),
  words: z.array(
    z.object({
      term: z.string().min(1),
      translation: z.string().min(1),
      partofSpeech: z.enum(PartOfSpeech),
      contextSentence: z.string().nullable(),
    }),
  ),
});
export type QuizCase = z.infer<typeof caseSchema>;
