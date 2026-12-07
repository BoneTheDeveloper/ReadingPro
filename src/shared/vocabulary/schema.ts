import { z } from "zod";
import { PartOfSpeech, VocabularyStatus } from "@/shared/enums";
import { NoteTypeSchema } from "./note-type";

/** Two saves are the same word when term and translation match after this. */
const normalizeVocabularyText = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLowerCase();

export const TermSchema = z.string().trim().min(1).max(80).transform(normalizeVocabularyText);
export const TranslationSchema = z.string().trim().min(1).max(200).transform(normalizeVocabularyText);

export const ContextSentenceSchema = z.string().trim().min(1).max(1000);

export const VocabularyInputSchema = z.object({
  term: TermSchema,
  translation: TranslationSchema,
  sourceLanguage: z.literal("en").default("en"),
  targetLanguage: z.literal("vi").default("vi"),
  partofSpeech: z.nativeEnum(PartOfSpeech),
  /* Where the word was met; stored on the first save only. */
  contextSentence: ContextSentenceSchema.optional(),
  passageId: z.string().uuid().optional(),
  /* The set to file the word in; the default set when absent. */
  vocabularySetId: z.string().uuid().optional(),
  /* Saves even when the same term and translation exist already. */
  allowDuplicate: z.boolean().optional(),
  /* The deck's default note type when absent. */
  noteType: NoteTypeSchema.optional(),
});

export type VocabularyInput = z.input<typeof VocabularyInputSchema>;
export type VocabularyInputParsed = z.output<typeof VocabularyInputSchema>;

/** One card of a word, with its own schedule. */
const VocabularyCardSchema = z.object({
  id: z.string().uuid(),
  /* 0 is the note type's first card, 1 its reverse card. */
  ordinal: z.number().int().min(0).max(1),
  status: z.nativeEnum(VocabularyStatus),
  dueAt: z.coerce.date(),
  lastReviewAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  /* Left out of study until switched back on. */
  suspended: z.boolean(),
  /* Left out of study until this moment. */
  buriedUntil: z.coerce.date().nullable(),
  reps: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
});

export type VocabularyCard = z.infer<typeof VocabularyCardSchema>;

/** A saved word (an Anki note) and its cards, first card first. */
export const VocabularyItemSchema = z.object({
  id: z.string().uuid(),
  term: z.string(),
  translation: z.string(),
  sourceLanguage: z.string(),
  targetLanguage: z.string(),
  partofSpeech: z.nativeEnum(PartOfSpeech),
  noteType: NoteTypeSchema,
  contextSentence: z.string().nullable(),
  /* Vietnamese for an example sentence the generator wrote. */
  contextTranslation: z.string().nullable(),
  /* Whether the generator wrote the sentence, rather than a passage. */
  contextGenerated: z.boolean(),
  passageId: z.string().uuid().nullable(),
  vocabularySetId: z.string().uuid(),
  createdAt: z.coerce.date(),
  cards: z.array(VocabularyCardSchema),
});

export type VocabularyItem = z.infer<typeof VocabularyItemSchema>;

export const VocabularyListResponseSchema = z.array(VocabularyItemSchema);

/* `details` of the `vocabulary.duplicate` error a save can answer with. */
export const VocabularyDuplicateDetailsSchema = z.object({
  existing: z.array(
    z.object({
      id: z.string().uuid(),
      term: z.string(),
      translation: z.string(),
      setName: z.string(),
    }),
  ),
});

export type VocabularyDuplicate = z.infer<typeof VocabularyDuplicateDetailsSchema>["existing"][number];

/* Edit form — the fields the user can change on a saved vocabulary item.
   The schedule is absent on purpose: only the scheduler and card actions write it. */

export const VocabularyUpdateInputSchema = z
  .object({
    term: TermSchema,
    translation: TranslationSchema,
    partofSpeech: z.nativeEnum(PartOfSpeech),
    /* Null removes the example sentence. */
    contextSentence: ContextSentenceSchema.nullable(),
    vocabularySetId: z.string().uuid(),
    /* A changed type adds the cards it lacks as new and deletes the ones it no longer has. */
    noteType: NoteTypeSchema,
  })
  .partial()
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: "Nothing to update",
  });

export type VocabularyUpdateInput = z.output<typeof VocabularyUpdateInputSchema>;

export const VocabularyIdParamSchema = z.object({
  id: z.string().uuid(),
});

/* ── Status counts ───────────────────────────────── */

export const VocabularyStatusCountsSchema = z.object({
  new: z.number().int().nonnegative(),
  learning: z.number().int().nonnegative(),
  review: z.number().int().nonnegative(),
  relearning: z.number().int().nonnegative(),
});

export type VocabularyStatusCounts = z.infer<typeof VocabularyStatusCountsSchema>;
