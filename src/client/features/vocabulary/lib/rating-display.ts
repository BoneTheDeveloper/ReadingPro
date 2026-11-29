import type { ReviewRating } from "@/shared/enums";

export const RATING_DISPLAY: Record<ReviewRating, { label: string; className: string }> = {
  AGAIN: { label: "Lại", className: "text-danger border-danger/40" },
  HARD: { label: "Khó", className: "text-muted-foreground border-input" },
  GOOD: { label: "Tốt", className: "text-success border-success/50" },
  EASY: { label: "Dễ", className: "text-blue-700 border-blue-700/40 dark:text-blue-300" },
};
