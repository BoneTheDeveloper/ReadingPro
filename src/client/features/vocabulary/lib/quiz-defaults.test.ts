import { describe, expect, it } from "vitest";
import type { QuizSummary } from "@/shared/vocabulary/quiz-schema";
import { previousScore, quizDefaults } from "./quiz-defaults";

const quiz = (over: Partial<QuizSummary>): QuizSummary => ({
  id: crypto.randomUUID(),
  setId: null,
  status: "COMPLETED",
  setName: null,
  filters: ["learned"],
  questionCount: 10,
  answered: 10,
  correct: 5,
  appliedAt: null,
  createdAt: new Date("2026-12-01"),
  ...over,
});

describe("quizDefaults", () => {
  it("starts with smart, 10 questions and every deck", () => {
    expect(quizDefaults([])).toEqual({ setId: undefined, filters: ["smart"], size: 10 });
  });

  it("repeats the last quiz, rounding its size, unless opened from a deck", () => {
    const last = quiz({ setId: "s1", filters: ["lapsed", "today"], questionCount: 4 });
    expect(quizDefaults([last])).toEqual({ setId: "s1", filters: ["lapsed", "today"], size: 5 });
    expect(quizDefaults([last], "s2").setId).toBe("s2");
  });
});

describe("previousScore", () => {
  it("is the last finished quiz on the same deck", () => {
    const now = quiz({ createdAt: new Date("2026-12-03") });
    const unfinished = quiz({ answered: 3, createdAt: new Date("2026-12-02") });
    const other = quiz({ setId: "s1", correct: 9, createdAt: new Date("2026-12-02") });
    const before = quiz({ correct: 6, createdAt: new Date("2026-12-01") });
    expect(previousScore([now, unfinished, other, before], now)).toBe(0.6);
    expect(previousScore([now], now)).toBeNull();
  });
});
