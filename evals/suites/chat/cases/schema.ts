import { z } from "zod";
import { caseId } from "../../../lib/cases";

export const caseSchema = z.object({
  id: caseId,
  note: z.string(),
  passage: z.object({ title: z.string(), content: z.string().min(1) }),
  language: z.enum(["en", "vi"]),
  question: z.string().min(1),
  expect: z.object({ judge: z.string().min(1) }),
});
export type ChatCase = z.infer<typeof caseSchema>;
