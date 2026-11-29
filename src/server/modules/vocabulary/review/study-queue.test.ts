import { describe, expect, it } from "vitest";
import { bucketOf, orderQueue, remainingAllowance, type QueueCard } from "./study-queue";

const now = new Date("2026-11-29T10:00:00Z");
const nextMidnight = new Date("2026-11-29T17:00:00Z");
const later = new Date("2026-11-29T16:00:00Z");

const card = (fields: Partial<QueueCard>): QueueCard => ({
  status: "REVIEW",
  dueAt: now,
  suspended: false,
  buriedUntil: null,
  ...fields,
});

describe("study queue", () => {
  it("counts a review card due later today, but a learning card only once its time has come", () => {
    expect(bucketOf(card({ dueAt: later }), now, nextMidnight)).toBe("due");
    expect(bucketOf(card({ status: "LEARNING", dueAt: later }), now, nextMidnight)).toBeNull();
    expect(bucketOf(card({ status: "RELEARNING" }), now, nextMidnight)).toBe("learning");
    expect(bucketOf(card({ dueAt: nextMidnight }), now, nextMidnight)).toBeNull();
  });

  it("leaves out suspended and still buried cards", () => {
    expect(bucketOf(card({ status: "NEW", suspended: true }), now, nextMidnight)).toBeNull();
    expect(bucketOf(card({ buriedUntil: later }), now, nextMidnight)).toBeNull();
    expect(bucketOf(card({ buriedUntil: now }), now, nextMidnight)).toBe("due");
  });

  it("never has a negative allowance", () => {
    expect(remainingAllowance(10, 3)).toBe(7);
    expect(remainingAllowance(2, 5)).toBe(0);
  });

  it("orders each mix with learning cards first", () => {
    const queue = { learning: ["l"], reviews: ["r1", "r2", "r3", "r4"], fresh: ["n1", "n2"] };

    expect(orderQueue(queue, "reviewFirst")).toEqual(["l", "r1", "r2", "r3", "r4", "n1", "n2"]);
    expect(orderQueue(queue, "newFirst")).toEqual(["l", "n1", "n2", "r1", "r2", "r3", "r4"]);
    expect(orderQueue(queue, "mixed")).toEqual(["l", "r1", "n1", "r2", "r3", "n2", "r4"]);
  });
});
