import { pool, type Queryable } from "@/server/lib/db";
import type { ReviewRating, VocabularyStatus } from "@/shared/enums";
import type { ReviewSession } from "@/shared/vocabulary/review-schema";
import { cardColumns, type CardRow } from "../cards/vocabulary-card-repository";
import type { VocabularyItemRow } from "../items/vocabulary-item-repository";

/** A card with its word and the passage the word was saved from, as review shows it. */
export type StudyCardRow = CardRow &
  Pick<
    VocabularyItemRow,
    | "term"
    | "translation"
    | "partofSpeech"
    | "noteType"
    | "contextSentence"
    | "contextTranslation"
    | "contextGenerated"
    | "vocabularySetId"
  > & { passage: { id: string; title: string } | null };

const CARD_SELECT = `SELECT ${cardColumns("c")}, i."term", i."translation", i."partofSpeech",
    i."noteType", i."contextSentence", i."contextTranslation", i."contextGenerated",
    i."vocabularySetId",
    CASE WHEN p."id" IS NULL THEN NULL
         ELSE json_build_object('id', p."id", 'title', p."title") END AS "passage"
  FROM "VocabularyCard" c
  JOIN "VocabularyItem" i ON i."id" = c."itemId"
  LEFT JOIN "Passage" p ON p."id" = i."passageId"`;

const SESSION_COLUMNS = `"id", "vocabularySetId", "startedAt", "endedAt", "cardsReviewed"`;

export async function findStudyCardForUser(
  userId: string,
  id: string,
  db: Queryable = pool,
): Promise<StudyCardRow | null> {
  const { rows } = await db.query<StudyCardRow>(
    `${CARD_SELECT} WHERE c."id" = $1 AND c."userId" = $2`,
    [id, userId],
  );
  return rows[0] ?? null;
}

const STUDYABLE = `NOT c."suspended" AND (c."buriedUntil" IS NULL OR c."buriedUntil" <= $2)`;

/**
 * Studied cards waiting today, oldest due first: learning cards whose time has
 * come and review cards due before `nextMidnight`. All sets when `setId` is null.
 */
export async function listDueCards(
  userId: string,
  now: Date,
  nextMidnight: Date,
  setId: string | null,
  db: Queryable = pool,
): Promise<StudyCardRow[]> {
  const { rows } = await db.query<StudyCardRow>(
    `${CARD_SELECT}
     WHERE c."userId" = $1 AND ${STUDYABLE}
       AND ((c."status" IN ('LEARNING', 'RELEARNING') AND c."dueAt" <= $2)
            OR (c."status" = 'REVIEW' AND c."dueAt" < $3))
       AND ($4::uuid IS NULL OR i."vocabularySetId" = $4)
     ORDER BY c."dueAt" ASC, c."ordinal"`,
    [userId, now, nextMidnight, setId],
  );
  return rows;
}

/**
 * Never-studied cards, by place in the queue (save date unless reset, a word's
 * first card before its reverse) or at random.
 */
export async function listNewCards(
  userId: string,
  now: Date,
  setId: string | null,
  order: "saved" | "random",
  limit: number,
  db: Queryable = pool,
): Promise<StudyCardRow[]> {
  const orderBy =
    order === "random" ? "random()" : `COALESCE(c."requeuedAt", c."createdAt"), c."ordinal"`;
  const { rows } = await db.query<StudyCardRow>(
    `${CARD_SELECT}
     WHERE c."userId" = $1 AND ${STUDYABLE} AND c."status" = 'NEW'
       AND ($3::uuid IS NULL OR i."vocabularySetId" = $3)
     ORDER BY ${orderBy}
     LIMIT $4`,
    [userId, now, setId, limit],
  );
  return rows;
}

/** Ratings since `since` of cards that were new, and of review cards. */
export async function countRatingsSince(
  userId: string,
  since: Date,
  db: Queryable = pool,
): Promise<{ newCount: number; reviewCount: number }> {
  const { rows } = await db.query<{ newCount: number; reviewCount: number }>(
    `SELECT (COUNT(*) FILTER (WHERE "status" = 'NEW'))::int AS "newCount",
            (COUNT(*) FILTER (WHERE "status" = 'REVIEW'))::int AS "reviewCount"
     FROM "ReviewLog" WHERE "userId" = $1 AND "reviewedAt" >= $2`,
    [userId, since],
  );
  return rows[0];
}

export async function createSession(
  userId: string,
  setId: string | null,
  db: Queryable = pool,
): Promise<ReviewSession> {
  const { rows } = await db.query<ReviewSession>(
    `INSERT INTO "ReviewSession" ("userId", "vocabularySetId") VALUES ($1, $2)
     RETURNING ${SESSION_COLUMNS}`,
    [userId, setId],
  );
  return rows[0];
}

export async function findSessionForUser(
  userId: string,
  id: string,
  db: Queryable = pool,
): Promise<ReviewSession | null> {
  const { rows } = await db.query<ReviewSession>(
    `SELECT ${SESSION_COLUMNS} FROM "ReviewSession" WHERE "id" = $1 AND "userId" = $2`,
    [id, userId],
  );
  return rows[0] ?? null;
}

/** Sets `endedAt` unless the session already ended, so the first end time stays. */
export async function endSession(
  userId: string,
  id: string,
  endedAt: Date,
  db: Queryable = pool,
): Promise<ReviewSession | null> {
  const { rows } = await db.query<ReviewSession>(
    `UPDATE "ReviewSession" SET "endedAt" = COALESCE("endedAt", $3)
     WHERE "id" = $1 AND "userId" = $2
     RETURNING ${SESSION_COLUMNS}`,
    [id, userId, endedAt],
  );
  return rows[0] ?? null;
}

/** Reads the session and locks its row until `tx` ends, ordering its writes. */
export async function lockSessionForUser(
  userId: string,
  id: string,
  tx: Queryable,
): Promise<ReviewSession | null> {
  const { rows } = await tx.query<ReviewSession>(
    `SELECT ${SESSION_COLUMNS} FROM "ReviewSession" WHERE "id" = $1 AND "userId" = $2 FOR UPDATE`,
    [id, userId],
  );
  return rows[0] ?? null;
}

export async function decrementCardsReviewed(id: string, db: Queryable = pool): Promise<void> {
  await db.query(
    `UPDATE "ReviewSession" SET "cardsReviewed" = GREATEST("cardsReviewed" - 1, 0) WHERE "id" = $1`,
    [id],
  );
}

export async function incrementCardsReviewed(id: string, db: Queryable = pool): Promise<void> {
  await db.query(
    `UPDATE "ReviewSession" SET "cardsReviewed" = "cardsReviewed" + 1 WHERE "id" = $1`,
    [id],
  );
}

export async function findLogByClientReviewId(
  clientReviewId: string,
  db: Queryable = pool,
): Promise<{ id: string; userId: string; cardId: string } | null> {
  const { rows } = await db.query<{ id: string; userId: string; cardId: string }>(
    `SELECT "id", "userId", "cardId" FROM "ReviewLog" WHERE "clientReviewId" = $1`,
    [clientReviewId],
  );
  return rows[0] ?? null;
}

/** Throws a unique violation when `clientReviewId` was already logged. */
export async function insertReviewLog(
  log: {
    userId: string;
    cardId: string;
    sessionId: string | null;
    clientReviewId: string;
    rating: ReviewRating;
    status: VocabularyStatus;
    dueAt: Date;
    stability: number;
    difficulty: number;
    learningSteps: number;
    elapsedDays: number;
    scheduledDays: number;
    durationMs: number | null;
    reviewedAt: Date;
  },
  db: Queryable = pool,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "ReviewLog" ("userId", "cardId", "sessionId", "clientReviewId",
       "rating", "status", "dueAt", "stability", "difficulty", "learningSteps", "elapsedDays",
       "scheduledDays", "durationMs", "reviewedAt")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
     RETURNING "id"`,
    [
      log.userId,
      log.cardId,
      log.sessionId,
      log.clientReviewId,
      log.rating,
      log.status,
      log.dueAt,
      log.stability,
      log.difficulty,
      log.learningSteps,
      log.elapsedDays,
      log.scheduledDays,
      log.durationMs,
      log.reviewedAt,
    ],
  );
  return rows[0].id;
}
