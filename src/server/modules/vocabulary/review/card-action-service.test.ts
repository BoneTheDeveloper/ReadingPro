import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { pool } from "@/server/lib/db";
import { createTestUser, deleteTestUsers } from "@/server/test/users";
import { listVocabularyItemsForUser, storeVocabularyItemForUser } from "../items/vocabulary-item-service";
import { getVocabularyStatsForUser } from "../items/vocabulary-stats-service";
import { updateStudySettingsForUser, getStudySettingsForUser } from "../settings/study-settings-service";
import {
  buryCardForUser,
  deleteWordForUser,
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

const row = async (cardId: string) =>
  (await pool.query(`SELECT * FROM "VocabularyCard" WHERE "id" = $1`, [cardId])).rows[0];

const itemRow = async (id: string) =>
  (await pool.query(`SELECT * FROM "VocabularyItem" WHERE "id" = $1`, [id])).rows[0];

const logs = async (userId: string) =>
  (await pool.query(`SELECT * FROM "ReviewLog" WHERE "userId" = $1 ORDER BY "reviewedAt"`, [userId]))
    .rows;

const queue = async (userId: string) => (await listDueCardsForUser(userId)).cards.map((c) => c.id);

async function setup() {
  const userId = await newUser();
  const word = await newWord(userId);
  const session = await startReviewSessionForUser(userId);
  return { userId, word, card: word.cards[0].id, sessionId: session.id };
}

const rating = (cardId: string) => ({
  cardId,
  rating: "GOOD" as const,
  clientReviewId: randomUUID(),
});

describe("card actions", () => {
  it("takes every action out of the queue and back, newest first", async () => {
    const { userId, word, card, sessionId } = await setup();
    const original = await row(card);

    const due = await setCardDueForUser(userId, card, { days: 3, sessionId });
    expect(due.item).toMatchObject({ id: word.id, cards: [{ status: "REVIEW" }] });
    const reset = await resetCardForUser(userId, card, { restorePosition: false, resetCounts: true, sessionId });
    expect(reset.item.cards[0]).toMatchObject({ status: "NEW", reps: 0 });
    const suspended = await suspendCardForUser(userId, card, { suspended: true, sessionId });
    expect(await queue(userId)).toEqual([]);
    const buried = await buryCardForUser(userId, card, sessionId);
    expect(buried.item.cards[0].buriedUntil!.getTime()).toBeGreaterThan(Date.now());

    for (const undoId of [buried.undoId, suspended.undoId, reset.undoId, due.undoId]) {
      await undoForUser(userId, sessionId, undoId!);
    }
    expect(await row(card)).toEqual(original);
    expect(await queue(userId)).toEqual([card]);
  });

  it("takes a rating back with its log and its count", async () => {
    const { userId, card, sessionId } = await setup();
    const original = await row(card);
    const { undoId } = await rateCardForUser(userId, sessionId, rating(card));

    const result = await undoForUser(userId, sessionId, undoId!);

    expect(result).toMatchObject({ action: "rate", card: { id: card, status: "NEW" } });
    expect(await row(card)).toEqual(original);
    expect(await logs(userId)).toEqual([]);
    expect((await endReviewSessionForUser(userId, sessionId)).cardsReviewed).toBe(0);
  });

  it("brings a deleted word back with its card and history", async () => {
    const userId = await newUser();
    const { id: sessionId } = await startReviewSessionForUser(userId);
    const word = await storeVocabularyItemForUser(userId, {
      term: "two",
      translation: "hai",
      sourceLanguage: "en",
      targetLanguage: "vi",
      partofSpeech: "NOUN",
      noteType: "basic_typing",
    });
    const [card] = word.cards.map((c) => c.id);
    await rateCardForUser(userId, sessionId, rating(card));
    const before = { item: await itemRow(word.id), card: await row(card), logs: await logs(userId) };
    const undoId = await deleteWordForUser(userId, word.id, { sessionId, cardId: card });
    expect(await listVocabularyItemsForUser(userId)).toEqual([]);

    const result = await undoForUser(userId, sessionId, undoId!);

    expect(result).toMatchObject({ action: "delete", card: { id: card, template: "typing" } });
    expect(await itemRow(word.id)).toEqual(before.item);
    expect(await row(card)).toEqual(before.card);
    expect(await logs(userId)).toEqual(before.logs);
  });

  it("undoes only the newest action, once", async () => {
    const { userId, card, sessionId } = await setup();
    const first = await buryCardForUser(userId, card, sessionId);
    const second = await suspendCardForUser(userId, card, { suspended: true, sessionId });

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
    const { userId, card, sessionId } = await setup();
    const buried = await buryCardForUser(userId, card, sessionId);
    await suspendCardForUser(userId, card, { suspended: true });

    await expect(undoForUser(userId, sessionId, buried.undoId!)).rejects.toMatchObject({
      reason: "review.undo_conflict",
    });
    expect((await row(card)).suspended).toBe(true);
  });

  it("forgets what a session left open for more than a day could undo", async () => {
    const { userId, word, sessionId } = await setup();
    await deleteWordForUser(userId, word.id, { sessionId });
    await pool.query(`UPDATE "ReviewUndo" SET "createdAt" = now() - interval '2 days' WHERE "userId" = $1`, [userId]);

    await startReviewSessionForUser(userId);

    const { rows } = await pool.query(`SELECT 1 FROM "ReviewUndo" WHERE "userId" = $1`, [userId]);
    expect(rows).toEqual([]);
  });

  it("hides another user's card and session", async () => {
    const { userId, word, card, sessionId } = await setup();
    const otherId = await newUser();
    const theirSession = await startReviewSessionForUser(otherId);
    const notFound = { reason: "vocabulary.not_found" };
    const cardNotFound = { reason: "vocabulary.card_not_found" };

    await expect(suspendCardForUser(otherId, card, { suspended: true })).rejects.toMatchObject(cardNotFound);
    await expect(setCardDueForUser(otherId, card, { days: 1 })).rejects.toMatchObject(cardNotFound);
    await expect(deleteWordForUser(otherId, word.id, {})).rejects.toMatchObject(notFound);
    await expect(deleteWordForUser(otherId, word.id, { sessionId: theirSession.id })).rejects.toMatchObject(notFound);
    await expect(buryCardForUser(userId, card, theirSession.id)).rejects.toMatchObject({
      reason: "review.session_not_found",
    });
    await expect(buryCardForUser(otherId, card, sessionId)).rejects.toMatchObject({
      reason: "review.session_not_found",
    });
  });

  it("grades outside a session once, counting toward today's stats", async () => {
    const userId = await newUser();
    const word = await newWord(userId);
    const grade = { rating: "AGAIN" as const, clientReviewId: randomUUID() };

    await gradeCardForUser(userId, word.cards[0].id, grade);
    await gradeCardForUser(userId, word.cards[0].id, grade);
    await suspendCardForUser(userId, (await newWord(userId, "other")).cards[0].id, { suspended: true });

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

    await updateStudySettingsForUser(userId, { level: "deep", dailyNewLimit: 5 });

    expect(await getStudySettingsForUser(userId)).toMatchObject({
      level: "deep",
      dailyNewLimit: 5,
      dailyReviewLimit: 200,
    });
    const { rows } = await pool.query(`SELECT "desiredRetention" FROM "User" WHERE "id" = $1`, [userId]);
    expect(rows[0].desiredRetention).toBe(0.95);
  });
});
