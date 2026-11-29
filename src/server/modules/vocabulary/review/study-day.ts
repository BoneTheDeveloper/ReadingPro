import { AppError } from "@/server/lib/errors";
import type { Queryable } from "@/server/lib/db";
import { findUserSettings } from "@/server/modules/user-settings";
import { createScheduler, nextMidnightInTimeZone, startOfDayInTimeZone } from "../fsrs-scheduler";
import { countRatingsSince } from "./review-repository";
import { remainingAllowance } from "./study-queue";

export async function loadStudyUser(userId: string, db?: Queryable) {
  const settings = await findUserSettings(userId, db);
  if (!settings) throw new AppError("auth.required", "User not found");
  return { ...settings, scheduler: createScheduler(settings) };
}

/** The user's local day and what is left of today's limits. */
export async function loadStudyDay(userId: string) {
  const user = await loadStudyUser(userId);
  const now = new Date();
  const done = await countRatingsSince(userId, startOfDayInTimeZone(now, user.timezone));
  return {
    user,
    now,
    nextMidnight: nextMidnightInTimeZone(now, user.timezone),
    newAllowance: remainingAllowance(user.dailyNewLimit, done.newCount),
    reviewAllowance: remainingAllowance(user.dailyReviewLimit, done.reviewCount),
  };
}
