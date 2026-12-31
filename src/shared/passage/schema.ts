import { z } from "zod";
import { CEFRLevel, ProcessingStatus, SourceType } from "@/shared/enums";
import { DEFAULT_TARGET_WORDS, MIN_TARGET_WORDS, PLAN_PASSAGE_LIMITS } from "@/shared/plan/plans";

export const passageSchema = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string(),
  content: z.string(),
  cefrLevel: z.enum(CEFRLevel).nullable(),
  wordCount: z.number().int(),
  sourceType: z.enum(SourceType),
  filePath: z.string().nullable(),
  createdAt: z.coerce.date(),
  youtubeUrl: z.string().nullable(),
  status: z.enum(ProcessingStatus),
});

const passageListItemSchema = passageSchema.pick({
  id: true,
  title: true,
  cefrLevel: true,
  wordCount: true,
  sourceType: true,
  status: true,
  createdAt: true,
}).extend({
  /** Why processing failed, such as "youtube.no_transcript"; null unless FAILED. */
  failureReason: z.string().nullable(),
});

export const passageListSchema = z.array(passageListItemSchema);

export type Passage = z.infer<typeof passageSchema>;
export type PassageListItem = z.infer<typeof passageListItemSchema>;

/** The band shown to learners, such as "B1–B2": a model's grade is not exact enough for one level. */
export const cefrBand = (level: CEFRLevel) => `${level[0]}1–${level[0]}2`;

// ── Rewrite options ───────────────────────────────────────────────────────────
// How the AI rewrites the source into a reading passage. It always stays close to
// the source and about as difficult; the learner chooses the tone and the length.

export const PassageTone = {
  NEUTRAL: "NEUTRAL",
  CONVERSATIONAL: "CONVERSATIONAL",
  ACADEMIC: "ACADEMIC",
  STORYTELLING: "STORYTELLING",
  JOURNALISTIC: "JOURNALISTIC",
} as const;
export type PassageTone = (typeof PassageTone)[keyof typeof PassageTone];
export const PASSAGE_TONE_LABEL: Record<PassageTone, string> = {
  NEUTRAL: "Trung tính",
  CONVERSATIONAL: "Thân mật",
  ACADEMIC: "Học thuật",
  STORYTELLING: "Kể chuyện",
  JOURNALISTIC: "Báo chí",
};

export const passageGenerationOptionsSchema = z.object({
  tone: z.enum(PassageTone).default(PassageTone.NEUTRAL),
  /** Target length of the rewritten passage; the server clamps it to the tier's maximum. */
  targetWords: z
    .number()
    .int()
    .min(MIN_TARGET_WORDS)
    .max(PLAN_PASSAGE_LIMITS.PRO.maxTargetWords)
    .default(DEFAULT_TARGET_WORDS),
});
export type PassageGenerationOptions = z.infer<typeof passageGenerationOptionsSchema>;

const rewriteOptions = { options: passageGenerationOptionsSchema.optional() };

export const CreatePassageInputSchema = z.discriminatedUnion("sourceType", [
  z.object({
    sourceType: z.literal("TEXT"),
    title: z.string().trim(),
    text: z.string().trim(),
    ...rewriteOptions,
  }),
  z.object({
    sourceType: z.literal("PDF"),
    title: z.string().trim(),
    text: z.string().trim(),
    ...rewriteOptions,
  }),
  z.object({
    sourceType: z.literal("YOUTUBE"),
    title: z.string().trim(),
    youtubeUrl: z.string().trim().url(),
    ...rewriteOptions,
  }),
]);

export type CreatePassageInput = z.infer<typeof CreatePassageInputSchema>;
