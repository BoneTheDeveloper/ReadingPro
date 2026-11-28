import type { ReviewRating } from "@/shared/enums";

/** What one review session added up to, for its summary. */
export type SessionTally = { grades: Record<ReviewRating, number>; durationMs: number };

export const EMPTY_TALLY: SessionTally = { grades: { AGAIN: 0, HARD: 0, GOOD: 0, EASY: 0 }, durationMs: 0 };
