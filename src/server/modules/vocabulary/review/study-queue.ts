/* Which cards wait today, and in what order. Pure, so the deck counts and the
   study queue follow the same rules. */
import type { VocabularyStatus } from "@/shared/enums";
import type { StudySettings } from "@/shared/vocabulary/settings-schema";

export type QueueCard = {
  status: VocabularyStatus;
  dueAt: Date;
  suspended: boolean;
  buriedUntil: Date | null;
};

export type QueueBucket = "new" | "learning" | "due";

/**
 * Where the card waits today, if anywhere. Learning steps wait for their
 * moment; a review card is due for the whole local day it falls on.
 */
export function bucketOf(card: QueueCard, now: Date, nextMidnight: Date): QueueBucket | null {
  if (card.suspended || (card.buriedUntil && card.buriedUntil > now)) return null;
  if (card.status === "NEW") return "new";
  if (card.status === "REVIEW") return card.dueAt < nextMidnight ? "due" : null;
  return card.dueAt <= now ? "learning" : null;
}

export const remainingAllowance = (limit: number, doneToday: number) =>
  Math.max(0, limit - doneToday);

/** Learning cards come first in every order. */
export function orderQueue<T>(
  { learning, reviews, fresh }: { learning: T[]; reviews: T[]; fresh: T[] },
  order: StudySettings["studyOrder"],
): T[] {
  if (order === "reviewFirst") return [...learning, ...reviews, ...fresh];
  if (order === "newFirst") return [...learning, ...fresh, ...reviews];

  // Spread the shorter list evenly through the longer one.
  const spread = [
    ...reviews.map((card, i) => ({ card, at: (i + 1) / (reviews.length + 1) })),
    ...fresh.map((card, i) => ({ card, at: (i + 1) / (fresh.length + 1) })),
  ].sort((a, b) => a.at - b.at);
  return [...learning, ...spread.map((entry) => entry.card)];
}
