import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { pool } from "@/server/lib/db";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { listVocabularyItemsForUser, storeVocabularyItemForUser } from "../items/vocabulary-item-service";
import { getVocabularyStatsForUser } from "../items/vocabulary-stats-service";
import { updateStudySettingsForUser, getStudySettingsForUser } from "../settings/study-settings-service";
import {
  buryCardForUser,
  deleteCardForUser,
  gradeCardForUser,
  resetCardForUser,
  setCardDueForUser,
  suspendCardForUser,
} from "./card-action-service";
import {
  endReviewSessionForUser,
  listDueCardsForUser,
  rateCardForUser,
  startReviewSessionForUser,
  undoForUser,
} from "./review-service";

const userIds: string[] = [];
afterEach(() => deleteTestUsers(userIds));

async function newUser() {
  const id = await createTestUser();
  userIds.push(id);
  return id;
}

async function newWord(userId: string, term = "word") {
  return storeVocabularyItemForUser(userId, {
    term,
    translation: `${term}-vi`,
    sourceLanguage: "en",
    targetLanguage: "vi",
    partofSpeech: "NOUN",
  });
}

const row = async (id: string) =>
  (await pool.query(`SELECT * FROM "VocabularyItem" WHERE "id" = $1`, [id])).rows[0];

const logs = async (userId: string) =>
  (await pool.query(`SELECT * FROM "ReviewLog" WHERE "userId" = $1 ORDER BY "reviewedAt"`, [userId]))
    .rows;

const queue = async (userId: string) => (await listDueCardsForUser(userId)).cards.map((c) => c.id);

async function setup() {
  const userId = await newUser();
  const word = await newWord(userId);
  const session = await startReviewSessionForUser(userId);
  return { userId, word, sessionId: session.id };
}

const rating = (vocabularyItemId: string) => ({
  vocabularyItemId,
  rating: "GOOD" as const,
  clientReviewId: randomUUID(),
});

describe("card actions", () => {
  it("takes every action out of the queue and back, newest first", async () => {
    const { userId, word, sessionId } = await setup();
    const original = await row(word.id);

    const due = await setCardDueForUser(userId, word.id, { days: 3, sessionId });
    expect(due.item).toMatchObject({ status: "REVIEW" });
    const reset = await resetCardForUser(userId, word.id, { restorePosition: false, resetCounts: true, sessionId });
    expect(reset.item).toMatchObject({ status: "NEW", reps: 0 });
    const suspended = await suspendCardForUser(userId, word.id, { suspended: true, sessionId });
    expect(await queue(userId)).toEqual([]);
    const buried = await buryCardForUser(userId, word.id, sessionId);
    expect(buried.item.buriedUntil!.getTime()).toBeGreaterThan(Date.now());

    for (const undoId of [buried.undoId, suspended.undoId, reset.undoId, due.undoId]) {
      await undoForUser(userId, sessionId, undoId!);
    }
    expect(await row(word.id)).toEqual(original);
    expect(await queue(userId)).toEqual([word.id]);
  });

  it("takes a rating back with its log and its count", async () => {
    const { userId, word, sessionId } = await setup();
    const original = await row(word.id);
    const { undoId } = await rateCardForUser(userId, sessionId, rating(word.id));

    const result = await undoForUser(userId, sessionId, undoId!);

    expect(result).toMatchObject({ action: "rate", card: { id: word.id, status: "NEW" } });
    expect(await row(word.id)).toEqual(original);
    expect(await logs(userId)).toEqual([]);
    expect((await endReviewSessionForUser(userId, sessionId)).cardsReviewed).toBe(0);
  });

  it("brings a deleted word back with its history", async () => {
    const { userId, word, sessionId } = await setup();
    await rateCardForUser(userId, sessionId, rating(word.id));
    const before = { item: await row(word.id), logs: await logs(userId) };
    const undoId = await deleteCardForUser(userId, word.id, sessionId);
    expect(await listVocabularyItemsForUser(userId)).toEqual([]);

    await undoForUser(userId, sessionId, undoId!);

    expect(await row(word.id)).toEqual(before.item);
    expect(await logs(userId)).toEqual(before.logs);
  });

  it("undoes only the newest action, once", async () => {
    const { userId, word, sessionId } = await setup();
    const first = await buryCardForUser(userId, word.id, sessionId);
    const second = await suspendCardForUser(userId, word.id, { suspended: true, sessionId });

    await expect(undoForUser(userId, sessionId, first.undoId!)).rejects.toMatchObject({
      reason: "review.undo_stale",
    });
    const twice = await Promise.allSettled([
      undoForUser(userId, sessionId, second.undoId!),
      undoForUser(userId, sessionId, second.undoId!),
    ]);
    expect(twice.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("refuses to undo over a change made since", async () => {
    const { userId, word, sessionId } = await setup();
    const buried = await buryCardForUser(userId, word.id, sessionId);
    await suspendCardForUser(userId, word.id, { suspended: true });

    await expect(undoForUser(userId, sessionId, buried.undoId!)).rejects.toMatchObject({
      reason: "review.undo_conflict",
    });
    expect((await row(word.id)).suspended).toBe(true);
  });

  it("forgets what a session left open for more than a day could undo", async () => {
    const { userId, word, sessionId } = await setup();
    await deleteCardForUser(userId, word.id, sessionId);
    await pool.query(`UPDATE "ReviewUndo" SET "createdAt" = now() - interval '2 days' WHERE "userId" = $1`, [userId]);

    await startReviewSessionForUser(userId);

    const { rows } = await pool.query(`SELECT 1 FROM "ReviewUndo" WHERE "userId" = $1`, [userId]);
    expect(rows).toEqual([]);
  });

  it("hides another user's card and session", async () => {
    const { userId, word, sessionId } = await setup();
    const otherId = await newUser();
    const theirSession = await startReviewSessionForUser(otherId);
    const notFound = { reason: "vocabulary.not_found" };

    await expect(suspendCardForUser(otherId, word.id, { suspended: true })).rejects.toMatchObject(notFound);
    await expect(setCardDueForUser(otherId, word.id, { days: 1 })).rejects.toMatchObject(notFound);
    await expect(deleteCardForUser(otherId, word.id)).rejects.toMatchObject(notFound);
    await expect(deleteCardForUser(otherId, word.id, theirSession.id)).rejects.toMatchObject(notFound);
    await expect(buryCardForUser(userId, word.id, theirSession.id)).rejects.toMatchObject({
      reason: "review.session_not_found",
    });
    await expect(buryCardForUser(otherId, word.id, sessionId)).rejects.toMatchObject({
      reason: "review.session_not_found",
    });
  });

  it("grades outside a session once, counting toward today's stats", async () => {
    const userId = await newUser();
    const word = await newWord(userId);
    const grade = { rating: "AGAIN" as const, clientReviewId: randomUUID() };

    await gradeCardForUser(userId, word.id, grade);
    await gradeCardForUser(userId, word.id, grade);
    await suspendCardForUser(userId, (await newWord(userId, "other")).id, { suspended: true });

    const stats = await getVocabularyStatsForUser(userId, { added: "m1", reviews: "y1" });
    expect(stats.today).toMatchObject({ reviewed: 1, correctRate: 0, added: 2 });
    expect(stats.added.total).toBe(2);
    expect(stats.reviews.total).toBe(1);
    expect(stats.calendar.days).toEqual([{ date: stats.today.date, count: 1 }]);
    expect(stats.counts).toEqual({ new: 0, learning: 1, review: 0, relearning: 0, suspended: 1 });
  });

  it("stores the study level as the desired retention", async () => {
    const userId = await newUser();
    expect(await getStudySettingsForUser(userId)).toMatchObject({ level: "normal", dailyNewLimit: 10 });

    await updateStudySettingsForUser(userId, { level: "deep", autoSpeak: true });

    expect(await getStudySettingsForUser(userId)).toMatchObject({
      level: "deep",
      autoSpeak: true,
      dailyReviewLimit: 200,
    });
    const { rows } = await pool.query(`SELECT "desiredRetention" FROM "User" WHERE "id" = $1`, [userId]);
    expect(rows[0].desiredRetention).toBe(0.95);
  });
});
