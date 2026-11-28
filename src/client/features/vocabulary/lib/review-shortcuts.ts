import type { ReviewRating } from "@/shared/enums";

/** The rating buttons in order; their position is also their number key. */
export const RATING_ORDER: ReviewRating[] = ["AGAIN", "HARD", "GOOD", "EASY"];

type ShortcutAction = { type: "flip" } | { type: "rate"; rating: ReviewRating } | { type: "speak" };

/** What a key press does on the review card; null leaves it to the browser. */
export function shortcutFor(key: string, flipped: boolean, onControl: boolean): ShortcutAction | null {
  // Space and Enter on a focused button or link already activate it.
  if ((key === " " || key === "Enter") && !onControl) return flipped ? null : { type: "flip" };
  if (key.toLowerCase() === "r") return { type: "speak" };
  const rating = flipped ? RATING_ORDER[Number(key) - 1] : undefined;
  return rating ? { type: "rate", rating } : null;
}
