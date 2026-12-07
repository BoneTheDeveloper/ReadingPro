import { z } from "zod";
import { ReviewRating } from "@/shared/enums";
import { VocabularyItemSchema } from "./schema";

/* Actions on one card. With a `sessionId` the action can be undone in that study session. */

const sessionId = z.string().uuid().optional();

const DUE_DAYS_MAX = 36_500;

export const CardDueInputSchema = z.object({
  /** Due this many days from now; 0 is today. */
  days: z.number().int().min(0).max(DUE_DAYS_MAX),
  sessionId,
});

export const CardResetInputSchema = z.object({
  /** Back to its place by save date; otherwise to the end of the new cards. */
  restorePosition: z.boolean(),
  /** Also zero the review and lapse counts. */
  resetCounts: z.boolean(),
  sessionId,
});

export const CardSuspendInputSchema = z.object({ suspended: z.boolean(), sessionId });

export const CardBuryInputSchema = z.object({ sessionId });

export const CardDeleteQuerySchema = z.object({
  sessionId,
  /** The card being studied, which undoing the delete shows again. */
  cardId: z.string().uuid().optional(),
});

export const CardGradeInputSchema = z.object({
  rating: z.nativeEnum(ReviewRating),
  /* Generated once per rating by the client; a resend reuses it. */
  clientReviewId: z.string().uuid(),
});

export type CardDueInput = z.infer<typeof CardDueInputSchema>;
export type CardResetInput = z.infer<typeof CardResetInputSchema>;
export type CardSuspendInput = z.infer<typeof CardSuspendInputSchema>;
export type CardGradeInput = z.infer<typeof CardGradeInputSchema>;

export const CardActionResponseSchema = z.object({
  item: VocabularyItemSchema,
  undoId: z.string().uuid().nullable(),
});

export type CardActionResponse = z.infer<typeof CardActionResponseSchema>;

export const CardDeleteResponseSchema = z.object({ undoId: z.string().uuid() });

export const CardPreviewResponseSchema = z.object({
  nextDue: z.object({
    AGAIN: z.coerce.date(),
    HARD: z.coerce.date(),
    GOOD: z.coerce.date(),
    EASY: z.coerce.date(),
  }),
});

export type CardPreviewResponse = z.infer<typeof CardPreviewResponseSchema>;
