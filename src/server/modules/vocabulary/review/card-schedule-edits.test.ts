import { describe, expect, it } from "vitest";
import { createScheduler, previewNextDue, type ScheduleState } from "../fsrs-scheduler";
import { resetToNew, setDueDate } from "./card-schedule-edits";

const scheduler = createScheduler({ desiredRetention: 0.9, fsrsParams: null });
const now = new Date("2026-11-29T10:00:00Z");

const fresh: ScheduleState = {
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

const studied: ScheduleState = {
  ...fresh,
  status: "REVIEW",
  stability: 12,
  difficulty: 5,
  scheduledDays: 10,
  reps: 4,
  lapses: 1,
  lastReviewAt: new Date("2026-11-19T10:00:00Z"),
};

const expectSchedulable = (state: ScheduleState) => {
  for (const due of Object.values(previewNextDue(scheduler, state, now))) {
    expect(Number.isFinite(due.getTime())).toBe(true);
    expect(due.getTime()).toBeGreaterThan(now.getTime());
  }
};

describe("card schedule edits", () => {
  it("turns a new card given a due date into a review card the scheduler accepts", () => {
    for (const days of [0, 7]) {
      const next = setDueDate(fresh, days, now, scheduler);
      expect(next).toMatchObject({ status: "REVIEW", scheduledDays: days, lastReviewAt: now });
      expect(next.stability).toBeGreaterThan(0);
      expect(next.difficulty).toBeGreaterThan(0);
      expectSchedulable(next);
    }
  });

  it("only moves the date of a studied card", () => {
    expect(setDueDate(studied, 3, now, scheduler)).toEqual({
      ...studied,
      dueAt: new Date("2026-12-02T10:00:00Z"),
      scheduledDays: 3,
    });
  });

  it("resets to a new card, keeping the counts unless asked", () => {
    expect(resetToNew(studied, { resetCounts: true }, now)).toEqual(fresh);
    expect(resetToNew(studied, { resetCounts: false }, now)).toEqual({ ...fresh, reps: 4, lapses: 1 });
    expect(previewNextDue(scheduler, resetToNew(studied, { resetCounts: true }, now), now)).toEqual(
      previewNextDue(scheduler, fresh, now),
    );
  });
});
