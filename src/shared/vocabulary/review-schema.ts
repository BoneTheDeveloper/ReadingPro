import { z } from "zod";
import { PartOfSpeech, ReviewRating, VocabularyStatus } from "@/shared/enums";
import { NoteTypeSchema } from "./note-type";

/** One card of a word as shown in review, with the due date each rating would produce. */
const ReviewCardSchema = z.object({
  /** The card. */
  id: z.string().uuid(),
  /** The word it belongs to. */
  itemId: z.string().uuid(),
  vocabularySetId: z.string().uuid(),
  noteType: NoteTypeSchema,
  template: z.enum(["forward", "typing", "cloze"]),
  term: z.string(),
  translation: z.string(),
  partofSpeech: z.nativeEnum(PartOfSpeech),
  status: z.nativeEnum(VocabularyStatus),
  dueAt: z.coerce.date(),
  scheduledDays: z.number().int().nonnegative(),
  contextSentence: z.string().nullable(),
  contextTranslation: z.string().nullable(),
  /** The sentence was written by the generator, not met while reading. */
  contextGenerated: z.boolean(),
  passage: z.object({ id: z.string().uuid(), title: z.string() }).nullable(),
  nextDue: z.object({
    AGAIN: z.coerce.date(),
    HARD: z.coerce.date(),
    GOOD: z.coerce.date(),
    EASY: z.coerce.date(),
  }),
});

export type ReviewCard = z.infer<typeof ReviewCardSchema>;

export const ReviewDueResponseSchema = z.object({
  cards: z.array(ReviewCardSchema),
  dueCount: z.number().int().nonnegative(),
  newCount: z.number().int().nonnegative(),
});

export type ReviewDueResponse = z.infer<typeof ReviewDueResponseSchema>;

export const ReviewDueQuerySchema = z.object({
  setId: z.string().uuid().optional(),
});

export const ReviewSessionSchema = z.object({
  id: z.string().uuid(),
  vocabularySetId: z.string().uuid().nullable(),
  startedAt: z.coerce.date(),
  endedAt: z.coerce.date().nullable(),
  cardsReviewed: z.number().int().nonnegative(),
});

export type ReviewSession = z.infer<typeof ReviewSessionSchema>;

export const ReviewSessionCreateInputSchema = z.object({
  setId: z.string().uuid().optional(),
});

export const ReviewSessionIdParamSchema = z.object({ id: z.string().uuid() });

export const ReviewRatingInputSchema = z.object({
  cardId: z.string().uuid(),
  rating: z.nativeEnum(ReviewRating),
  /* Generated once per rating by the client; a resend reuses it. */
  clientReviewId: z.string().uuid(),
  durationMs: z.number().int().min(0).max(600_000).optional(),
});

export type ReviewRatingInput = z.infer<typeof ReviewRatingInputSchema>;

export const ReviewRatingResponseSchema = z.object({
  card: ReviewCardSchema,
  /** Takes the rating back; null when it can no longer be undone. */
  undoId: z.string().uuid().nullable(),
});

export type ReviewRatingResponse = z.infer<typeof ReviewRatingResponseSchema>;

export const ReviewUndoInputSchema = z.object({ undoId: z.string().uuid() });

const UNDO_ACTIONS = ["rate", "bury", "suspend", "due", "reset", "delete"] as const;

export type UndoAction = (typeof UNDO_ACTIONS)[number];

export const ReviewUndoResponseSchema = z.object({
  card: ReviewCardSchema,
  action: z.enum(UNDO_ACTIONS),
});

export type ReviewUndoResponse = z.infer<typeof ReviewUndoResponseSchema>;
