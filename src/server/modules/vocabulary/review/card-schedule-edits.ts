/* The only schedule changes made outside the scheduler. A card that is not NEW
   must keep a positive stability and a last review, or FSRS cannot work with it. */
import type { FSRS } from "ts-fsrs";
import { schedule, type ScheduleState } from "../fsrs-scheduler";

const DAY_MS = 86_400_000;

/** A never-studied card, matching the column defaults. */
function blankState(now: Date): ScheduleState {
  return {
    status: "NEW",
    dueAt: now,
    stability: 0,
    difficulty: 0,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    lastReviewAt: null,
  };
}

/** Due in `days` days. A new card becomes a review card, as if first answered "good". */
export function setDueDate(
  state: ScheduleState,
  days: number,
  now: Date,
  scheduler: FSRS,
): ScheduleState {
  const moved = { ...state, dueAt: new Date(now.getTime() + days * DAY_MS), scheduledDays: days };
  if (state.status !== "NEW") return moved;
  return {
    ...moved,
    status: "REVIEW",
    stability: Math.max(days, 1),
    difficulty: schedule(scheduler, blankState(now), "GOOD", now).next.difficulty,
    lastReviewAt: now,
  };
}

export function resetToNew(
  state: ScheduleState,
  { resetCounts }: { resetCounts: boolean },
  now: Date,
): ScheduleState {
  const blank = blankState(now);
  return resetCounts ? blank : { ...blank, reps: state.reps, lapses: state.lapses };
}
