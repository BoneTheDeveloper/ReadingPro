import { z } from "zod";

/* AI review quiz: questions over words the user has already learned. */

/**
 * "smart" is the default and stands alone: words forgotten today, fading and
 * often lapsed words, topped up with learned ones when they are too few.
 */
export const QUIZ_FILTERS = ["smart", "today", "fading", "lapsed", "learned", "recent"] as const;
export type QuizFilter = (typeof QUIZ_FILTERS)[number];
export const QUIZ_DEFAULT_SIZE = 10;

export const QUIZ_SIZES = [5, 10, 20] as const;
export const QUIZ_MIN_WORDS = 4;

const QUIZ_TYPES = ["meaning", "cloze", "usage"] as const;
export type QuizType = (typeof QUIZ_TYPES)[number];

export const QuizCreateInputSchema = z.object({
  /** One deck, or every deck when absent. */
  setId: z.string().uuid().optional(),
  /** Words matching any of these filters; several make a more varied quiz. */
  filters: z
    .array(z.enum(QUIZ_FILTERS))
    .min(1)
    .max(QUIZ_FILTERS.length)
    .refine((filters) => new Set(filters).size === filters.length, "Each filter once")
    .refine((filters) => !filters.includes("smart") || filters.length === 1, "Smart stands alone"),
  size: z.union([z.literal(5), z.literal(10), z.literal(20)]),
});
export type QuizCreateInput = z.infer<typeof QuizCreateInputSchema>;

const QuizQuestionSchema = z.object({
  cardId: z.string().uuid(),
  term: z.string(),
  type: z.enum(QUIZ_TYPES),
  stem: z.string(),
  options: z.array(z.string()).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanationVi: z.string(),
});
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

/** What the workflow stores in "content". */
export const QuizContentSchema = z.object({ questions: z.array(QuizQuestionSchema) });

const QUIZ_STATUSES = ["PENDING", "COMPLETED", "FAILED"] as const;

/** A saved quiz in the list: enough to show its state and score. */
export const QuizSummarySchema = z.object({
  id: z.string().uuid(),
  setId: z.string().uuid().nullable(),
  status: z.enum(QUIZ_STATUSES),
  setName: z.string().nullable(),
  filters: z.array(z.enum(QUIZ_FILTERS)),
  questionCount: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correct: z.number().int().nonnegative(),
  appliedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
});
export type QuizSummary = z.infer<typeof QuizSummarySchema>;

export const QuizDetailSchema = QuizSummarySchema.extend({
  /** Null until the workflow completes. */
  questions: z.array(QuizQuestionSchema).nullable(),
  answers: z.array(z.number().int().min(0).max(3)),
});
export type QuizDetail = z.infer<typeof QuizDetailSchema>;

export const QuizIdParamSchema = z.object({ id: z.string().uuid() });

export const QuizProgressInputSchema = z.object({
  answers: z.array(z.number().int().min(0).max(3)).max(20),
});
export type QuizProgressInput = z.infer<typeof QuizProgressInputSchema>;

export const QuizApplyInputSchema = z.object({
  items: z
    .array(z.object({ cardId: z.string().uuid(), clientReviewId: z.string().uuid() }))
    .min(1)
    .max(20),
});
export type QuizApplyInput = z.infer<typeof QuizApplyInputSchema>;

const QUIZ_SKIP_REASONS = ["not_review", "reviewed_today", "not_found"] as const;

export const QuizApplyResponseSchema = z.object({
  /** Cards graded Again: now relearning. */
  relearning: z.array(z.string().uuid()),
  skipped: z.array(z.object({ cardId: z.string().uuid(), reason: z.enum(QUIZ_SKIP_REASONS) })),
});
export type QuizApplyResponse = z.infer<typeof QuizApplyResponseSchema>;
