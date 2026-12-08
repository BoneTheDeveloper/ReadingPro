import { randomUUID } from "node:crypto";
import { generateObject } from "ai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { pool } from "@/server/lib/db";
import { QuizCreateInputSchema } from "@/shared/vocabulary/quiz-schema";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { storeVocabularyItemForUser } from "../items/vocabulary-item-service";
import { quizOutputSchema } from "./quiz-prompts";
import { generateAndStoreQuiz } from "./quiz-generator";
import {
  applyQuizForUser,
  createQuizForUser,
  getQuizForUser,
  listQuizzesForUserSummary,
  retryQuizForUser,
  saveQuizProgressForUser,
} from "./quiz-service";
import { quizGenerationWorkflow } from "./workflow/index";
import { failQuizStep } from "./workflow/steps";

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateObject: vi.fn(),
}));

// The workflow runtime is not running in tests; each test runs the step itself.
vi.mock("workflow/api", () => ({ start: vi.fn() }));

const userIds: string[] = [];
afterEach(() => deleteTestUsers(userIds));

async function newUser(tier: "FREE" | "PRO" = "PRO") {
  const id = await createTestUser({ tier });
  userIds.push(id);
  return id;
}

/** Saves words and puts their cards in REVIEW, last reviewed `daysAgo` days ago. */
async function learnedWords(userId: string, count: number, daysAgo = 3): Promise<string[]> {
  const cardIds: string[] = [];
  for (let i = 0; i < count; i++) {
    const item = await storeVocabularyItemForUser(userId, {
      term: `word${i}${randomUUID().slice(0, 6)}`,
      translation: `nghĩa${i}`,
      sourceLanguage: "en",
      targetLanguage: "vi",
      partofSpeech: "NOUN",
    });
    cardIds.push(item.cards[0]!.id);
  }
  await pool.query(
    `UPDATE "VocabularyCard" SET "status" = 'REVIEW', "stability" = 5, "difficulty" = 5, "reps" = 3,
       "lastReviewAt" = now() - make_interval(days => $2), "dueAt" = now() + interval '5 days'
     WHERE "id" = ANY($1::uuid[])`,
    [cardIds, daysAgo],
  );
  return cardIds;
}

const model = vi.mocked(generateObject);
/**
 * Answers only the quiz call: saving a word also starts background AI work,
 * which must not use up or trip over the quiz's mocked answer.
 */
const forQuiz = (answer: () => unknown) =>
  model.mockImplementation((async (args?: { schema?: unknown }) =>
    args?.schema === quizOutputSchema ? answer() : new Promise(() => {})) as never);
/** A well-formed answer for every possible ref; unknown refs are dropped by the service. */
function answerEverything() {
  forQuiz(() => ({
    object: {
      questions: Array.from({ length: 20 }, (_, i) => ({
        ref: i + 1,
        stem: "Chọn đáp án ____",
        options: ["đúng", "x", "y", "z"],
        correctIndex: 0,
        explanationVi: "vì vậy",
      })),
    },
  }));
}

const usage = async (userId: string) =>
  (
    await pool.query(`SELECT "count" FROM "UsageCounter" WHERE "userId" = $1 AND "feature" = 'review_quiz'`, [
      userId,
    ])
  ).rows[0]?.count ?? 0;


beforeEach(() => {
  model.mockReset();
  vi.mocked(start).mockReset();
});

/** Creates a quiz and runs its background step, as the workflow would. */
async function readyQuiz(userId: string, size: 5 | 10 | 20 = 5) {
  answerEverything();
  const { id } = await createQuizForUser(userId, { filters: ["learned"], size });
  await generateAndStoreQuiz(id);
  return getQuizForUser(userId, id);
}

describe("createQuizForUser", () => {
  it("rejects Free before anything else", async () => {
    const userId = await newUser("FREE");
    await expect(createQuizForUser(userId, { filters: ["learned"], size: 5 })).rejects.toMatchObject({
      reason: "plan.pro_required",
    });
  });

  it("needs at least four learned words and spends nothing without them", async () => {
    const userId = await newUser();
    await learnedWords(userId, 3);
    await expect(createQuizForUser(userId, { filters: ["learned"], size: 5 })).rejects.toMatchObject({
      reason: "vocabulary_quiz.too_few_words",
    });
    expect(await usage(userId)).toBe(0);
    expect(start).not.toHaveBeenCalled();
  });

  it("saves a PENDING quiz, spends one unit and hands it to the workflow without waiting", async () => {
    const userId = await newUser();
    await learnedWords(userId, 6);

    const quiz = await createQuizForUser(userId, { filters: ["learned"], size: 5 });
    expect(quiz).toMatchObject({ status: "PENDING", questionCount: 5, answered: 0, setName: null });
    expect(start).toHaveBeenCalledWith(quizGenerationWorkflow, [{ quizId: quiz.id, jobId: expect.any(String) }]);
    expect(model).not.toHaveBeenCalled();
    expect(await usage(userId)).toBe(1);
    expect((await getQuizForUser(userId, quiz.id)).questions).toBeNull();
  });
});

describe("generateAndStoreQuiz", () => {
  it("stores one question per learned card and completes the quiz", async () => {
    const userId = await newUser();
    const cards = await learnedWords(userId, 6);
    await storeVocabularyItemForUser(userId, {
      term: "fresh",
      translation: "mới",
      sourceLanguage: "en",
      targetLanguage: "vi",
      partofSpeech: "NOUN",
    });

    const quiz = await readyQuiz(userId);
    expect(quiz.status).toBe("COMPLETED");
    expect(quiz.questions).toHaveLength(5);
    expect(quiz.questions!.every((q) => cards.includes(q.cardId))).toBe(true);
    expect(new Set(quiz.questions!.map((q) => q.cardId)).size).toBe(5);
    expect(await listQuizzesForUserSummary(userId)).toEqual([expect.objectContaining({ id: quiz.id })]);
  });

  it("throws on a model failure, leaving the quiz for the workflow to fail, unit kept", async () => {
    const userId = await newUser();
    await learnedWords(userId, 4);
    const { id } = await createQuizForUser(userId, { filters: ["learned"], size: 5 });
    forQuiz(() => {
      throw new Error("timeout");
    });
    await expect(generateAndStoreQuiz(id)).rejects.toThrow("timeout");
    expect((await getQuizForUser(userId, id)).status).toBe("PENDING");
    expect(await usage(userId)).toBe(1);
  });
});

describe("quiz filters", () => {
  it("takes words matching any of the chosen filters", async () => {
    const userId = await newUser();
    const learned = await learnedWords(userId, 2);
    const lapsed = await learnedWords(userId, 3, 20);
    await pool.query(`UPDATE "VocabularyCard" SET "status" = 'RELEARNING', "lapses" = 3 WHERE "id" = ANY($1::uuid[])`, [
      lapsed,
    ]);
    answerEverything();

    await expect(createQuizForUser(userId, { filters: ["lapsed"], size: 5 })).rejects.toMatchObject({
      reason: "vocabulary_quiz.too_few_words",
    });
    const { id } = await createQuizForUser(userId, { filters: ["learned", "lapsed"], size: 5 });
    await generateAndStoreQuiz(id);
    const quiz = await getQuizForUser(userId, id);
    expect(quiz.questions!.map((q) => q.cardId).sort()).toEqual([...learned, ...lapsed].sort());
  });
});

describe("smart and today", () => {
  it("smart puts weak words first and fills up with learned ones", async () => {
    const userId = await newUser();
    const learned = await learnedWords(userId, 6);
    const weak = await learnedWords(userId, 2, 20);
    await pool.query(`UPDATE "VocabularyCard" SET "lapses" = 3 WHERE "id" = ANY($1::uuid[])`, [weak]);
    // Learned words fresh enough not to count as fading.
    await pool.query(`UPDATE "VocabularyCard" SET "stability" = 500 WHERE "id" = ANY($1::uuid[])`, [learned]);
    answerEverything();

    const { id } = await createQuizForUser(userId, { filters: ["smart"], size: 5 });
    await generateAndStoreQuiz(id);
    const cards = (await getQuizForUser(userId, id)).questions!.map((q) => q.cardId);
    expect(cards).toHaveLength(5);
    expect(weak.every((card) => cards.includes(card))).toBe(true);
  });

  it("today takes the cards rated Again today", async () => {
    const userId = await newUser();
    const cards = await learnedWords(userId, 5);
    const quiz = await readyQuiz(userId);
    const missed = quiz.questions!.slice(0, 4).map((q) => ({ cardId: q.cardId, clientReviewId: randomUUID() }));
    await applyQuizForUser(userId, quiz.id, { items: missed });

    answerEverything();
    const { id } = await createQuizForUser(userId, { filters: ["today"], size: 5 });
    await generateAndStoreQuiz(id);
    const taken = (await getQuizForUser(userId, id)).questions!.map((q) => q.cardId).sort();
    expect(taken).toEqual(missed.map((m) => m.cardId).sort());
    expect(cards).toEqual(expect.arrayContaining(taken));
  });

  it("smart refuses to mix with other filters", () => {
    expect(QuizCreateInputSchema.safeParse({ filters: ["smart", "learned"], size: 5 }).success).toBe(false);
  });
});

describe("failure and retry", () => {
  it("gives the use back once when the workflow fails, and a retry spends one again", async () => {
    const userId = await newUser();
    await learnedWords(userId, 4);
    const { id } = await createQuizForUser(userId, { filters: ["learned"], size: 5 });
    expect(await usage(userId)).toBe(1);
    const [[, [run]]] = vi.mocked(start).mock.calls as unknown as [[unknown, [{ quizId: string; jobId: string }]]];

    await failQuizStep(run);
    await failQuizStep(run);
    expect((await getQuizForUser(userId, id)).status).toBe("FAILED");
    expect(await usage(userId)).toBe(0);

    vi.mocked(start).mockClear();
    expect(await retryQuizForUser(userId, id)).toMatchObject({ status: "PENDING" });
    const [[, [retry]]] = vi.mocked(start).mock.calls as unknown as [[unknown, [{ quizId: string; jobId: string }]]];
    expect(retry.quizId).toBe(id);
    expect(retry.jobId).not.toBe(run.jobId);
    expect(await usage(userId)).toBe(1);
    await expect(retryQuizForUser(userId, id)).rejects.toMatchObject({ reason: "vocabulary_quiz.not_ready" });
  });
});

describe("progress", () => {
  it("keeps the answers so far and scores them", async () => {
    const userId = await newUser();
    await learnedWords(userId, 4);
    const quiz = await readyQuiz(userId);
    const right = quiz.questions![0]!.correctIndex;
    const wrong = (quiz.questions![1]!.correctIndex + 1) % 4;

    await saveQuizProgressForUser(userId, quiz.id, { answers: [right, wrong] });
    expect(await getQuizForUser(userId, quiz.id)).toMatchObject({ answers: [right, wrong], answered: 2, correct: 1 });
  });

  it("refuses progress on a quiz that is not ready, or not the user's", async () => {
    const userId = await newUser();
    await learnedWords(userId, 4);
    const { id } = await createQuizForUser(userId, { filters: ["learned"], size: 5 });
    await expect(saveQuizProgressForUser(userId, id, { answers: [0] })).rejects.toMatchObject({
      reason: "vocabulary_quiz.not_ready",
    });
    const other = await newUser();
    await expect(getQuizForUser(other, id)).rejects.toMatchObject({ reason: "vocabulary_quiz.not_found" });
  });
});

describe("applyQuizForUser", () => {
  it("sends a missed REVIEW card to relearning once and marks the quiz applied", async () => {
    const userId = await newUser();
    await learnedWords(userId, 4);
    const quiz = await readyQuiz(userId);
    const cardId = quiz.questions![0]!.cardId;

    expect(await applyQuizForUser(userId, quiz.id, { items: [{ cardId, clientReviewId: randomUUID() }] })).toEqual({
      relearning: [cardId],
      skipped: [],
    });
    const row = (await pool.query(`SELECT "status", "lapses" FROM "VocabularyCard" WHERE "id" = $1`, [cardId])).rows[0];
    expect(row).toEqual({ status: "RELEARNING", lapses: 1 });
    expect((await getQuizForUser(userId, quiz.id)).appliedAt).not.toBeNull();

    const again = await applyQuizForUser(userId, quiz.id, { items: [{ cardId, clientReviewId: randomUUID() }] });
    expect(again.skipped).toEqual([{ cardId, reason: "not_review" }]);
  });

  it("skips a card graded today and a card outside the quiz", async () => {
    const userId = await newUser();
    await learnedWords(userId, 4);
    const quiz = await readyQuiz(userId);
    const today = quiz.questions![0]!.cardId;
    await pool.query(`UPDATE "VocabularyCard" SET "lastReviewAt" = now() WHERE "id" = $1`, [today]);
    const [outside] = await learnedWords(userId, 1);

    const result = await applyQuizForUser(userId, quiz.id, {
      items: [
        { cardId: today, clientReviewId: randomUUID() },
        { cardId: outside!, clientReviewId: randomUUID() },
      ],
    });
    expect(result).toEqual({
      relearning: [],
      skipped: [
        { cardId: today, reason: "reviewed_today" },
        { cardId: outside, reason: "not_found" },
      ],
    });
  });
});
