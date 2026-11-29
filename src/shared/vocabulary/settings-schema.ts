import { z } from "zod";

/** How hard to review: each level is an FSRS desired retention. */
export const RETENTION_BY_LEVEL = { light: 0.85, normal: 0.9, deep: 0.95 } as const;

export type StudyLevel = keyof typeof RETENTION_BY_LEVEL;

export const DAILY_NEW_LIMIT_MAX = 999;
export const DAILY_REVIEW_LIMIT_MAX = 9999;

/** One set of study settings per user, used by every deck. */
export const StudySettingsSchema = z.object({
  /** New cards introduced per local day, across all decks. */
  dailyNewLimit: z.number().int().min(0).max(DAILY_NEW_LIMIT_MAX),
  /** Review cards answered per local day, across all decks. */
  dailyReviewLimit: z.number().int().min(0).max(DAILY_REVIEW_LIMIT_MAX),
  newCardOrder: z.enum(["saved", "random"]),
  studyOrder: z.enum(["reviewFirst", "newFirst", "mixed"]),
  level: z.enum(["light", "normal", "deep"]),
  /** Speak the word when its card appears. */
  autoSpeak: z.boolean(),
});

export type StudySettings = z.infer<typeof StudySettingsSchema>;

export const StudySettingsUpdateSchema = StudySettingsSchema.partial().refine(
  (input) => Object.values(input).some((value) => value !== undefined),
  { message: "Nothing to update" },
);

export type StudySettingsUpdate = z.infer<typeof StudySettingsUpdateSchema>;

export const STUDY_SETTINGS_DEFAULT: StudySettings = {
  dailyNewLimit: 10,
  dailyReviewLimit: 200,
  newCardOrder: "saved",
  studyOrder: "reviewFirst",
  level: "normal",
  autoSpeak: false,
};
