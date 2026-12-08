import { pool, type Queryable } from "@/server/lib/db";
import type { PartOfSpeech, ProcessingStatus } from "@/shared/enums";
import type { QuizFilter } from "@/shared/vocabulary/quiz-schema";

export type QuizCandidate = {
  cardId: string;
  term: string;
  translation: string;
  partofSpeech: PartOfSpeech;
  contextSentence: string | null;
};

/** Days since the last review over stability: the higher, the closer to forgotten. */
const FADING = `EXTRACT(EPOCH FROM (now() - c."lastReviewAt")) / 86400 / GREATEST(c."stability", 0.1)`;

/** The filters that are a query; "smart" is a mix of them, made in the service. */
export type WordFilter = Exclude<QuizFilter, "smart">;

const FILTERS: Record<WordFilter, { where: string; order: string }> = {
  // $4: the start of the user's day.
  today: {
    where: `c."id" IN (SELECT l."cardId" FROM "ReviewLog" l
                       WHERE l."userId" = $1 AND l."rating" = 'AGAIN' AND l."reviewedAt" >= $4)`,
    order: "random()",
  },
  learned: { where: `c."status" = 'REVIEW'`, order: "random()" },
  lapsed: { where: `c."lapses" >= 2`, order: `c."lapses" DESC, random()` },
  // About as long since the review as the memory lasts: recall is dropping.
  fading: { where: `c."status" = 'REVIEW' AND c."lastReviewAt" IS NOT NULL AND ${FADING} >= 0.9`, order: `${FADING} DESC` },
  recent: { where: `c."lastReviewAt" >= now() - interval '7 days'`, order: "random()" },
};

/**
 * Studied, unsuspended cards that match any of the filters. One filter keeps
 * its own order (most lapses, closest to forgotten); several are mixed at
 * random so no filter crowds out the others. Never a NEW card: there is
 * nothing learned to test yet.
 */
export async function listQuizCandidates(
  userId: string,
  filters: WordFilter[],
  setId: string | undefined,
  limit: number,
  startOfDay: Date,
  db: Queryable = pool,
): Promise<QuizCandidate[]> {
  const where = filters.map((filter) => `(${FILTERS[filter].where})`).join(" OR ");
  // The start of the day only when "today" uses it: Postgres rejects an unused parameter.
  const params = [userId, setId ?? null, limit, ...(filters.includes("today") ? [startOfDay] : [])];
  const order = filters.length === 1 ? FILTERS[filters[0]!].order : "random()";
  const { rows } = await db.query<QuizCandidate>(
    `SELECT c."id" AS "cardId", i."term", i."translation", i."partofSpeech", i."contextSentence"
     FROM "VocabularyCard" c JOIN "VocabularyItem" i ON i."id" = c."itemId"
     WHERE c."userId" = $1 AND ($2::uuid IS NULL OR i."vocabularySetId" = $2)
       AND c."status" <> 'NEW' AND NOT c."suspended" AND (${where})
     ORDER BY ${order}
     LIMIT $3`,
    params,
  );
  return rows;
}

export type QuizRow = {
  id: string;
  setId: string | null;
  status: ProcessingStatus;
  setName: string | null;
  filters: QuizFilter[];
  words: unknown;
  content: unknown;
  progress: unknown;
  appliedAt: Date | null;
  createdAt: Date;
};

const QUIZ_COLUMNS = `q."id", q."vocabularySetId" AS "setId", q."status", s."name" AS "setName", q."filters", q."words", q."content",
  q."progress", q."appliedAt", q."createdAt"`;
const QUIZ_FROM = `"VocabularyQuiz" q LEFT JOIN "VocabularySet" s ON s."id" = q."vocabularySetId"`;

export async function insertQuiz(
  input: { userId: string; setId: string | undefined; filters: QuizFilter[]; words: object },
  db: Queryable = pool,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "VocabularyQuiz" ("userId", "vocabularySetId", "filters", "words")
     VALUES ($1, $2, $3, $4::jsonb) RETURNING "id"`,
    [input.userId, input.setId ?? null, input.filters, JSON.stringify(input.words)],
  );
  return rows[0]!.id;
}

/** Null when the user owns no such quiz. */
export async function findQuizForUser(userId: string, id: string, db: Queryable = pool): Promise<QuizRow | null> {
  const { rows } = await db.query<QuizRow>(
    `SELECT ${QUIZ_COLUMNS} FROM ${QUIZ_FROM} WHERE q."id" = $1 AND q."userId" = $2`,
    [id, userId],
  );
  return rows[0] ?? null;
}

/** The user's newest quizzes. */
export async function listQuizzesForUser(userId: string, limit: number, db: Queryable = pool): Promise<QuizRow[]> {
  const { rows } = await db.query<QuizRow>(
    `SELECT ${QUIZ_COLUMNS} FROM ${QUIZ_FROM} WHERE q."userId" = $1 ORDER BY q."createdAt" DESC LIMIT $2`,
    [userId, limit],
  );
  return rows;
}

/** The workflow's input: the picked words. Null when the quiz is gone. */
export async function findQuizWords(id: string, db: Queryable = pool): Promise<unknown> {
  const { rows } = await db.query<{ words: unknown }>(`SELECT "words" FROM "VocabularyQuiz" WHERE "id" = $1`, [id]);
  return rows[0]?.words ?? null;
}

/**
 * Only a PENDING quiz moves on, so a late retry never overwrites a result.
 * Returns the owner when the quiz did move, null otherwise.
 */
export async function finishQuiz(
  id: string,
  result: { status: "COMPLETED"; content: object } | { status: "FAILED" },
  db: Queryable = pool,
): Promise<string | null> {
  const { rows } = await db.query<{ userId: string }>(
    `UPDATE "VocabularyQuiz" SET "status" = $2, "content" = $3::jsonb
     WHERE "id" = $1 AND "status" = 'PENDING' RETURNING "userId"`,
    [id, result.status, "content" in result ? JSON.stringify(result.content) : null],
  );
  return rows[0]?.userId ?? null;
}

/** A FAILED quiz goes back to PENDING for another run. False when it was not FAILED. */
export async function requeueQuiz(userId: string, id: string, db: Queryable = pool): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE "VocabularyQuiz" SET "status" = 'PENDING', "content" = NULL
     WHERE "id" = $1 AND "userId" = $2 AND "status" = 'FAILED'`,
    [id, userId],
  );
  return rowCount === 1;
}

export async function updateQuizProgress(
  userId: string,
  id: string,
  progress: object,
  db: Queryable = pool,
): Promise<void> {
  await db.query(`UPDATE "VocabularyQuiz" SET "progress" = $3::jsonb WHERE "id" = $1 AND "userId" = $2`, [
    id,
    userId,
    JSON.stringify(progress),
  ]);
}

export async function markQuizApplied(userId: string, id: string, db: Queryable = pool): Promise<void> {
  await db.query(
    `UPDATE "VocabularyQuiz" SET "appliedAt" = COALESCE("appliedAt", now()) WHERE "id" = $1 AND "userId" = $2`,
    [id, userId],
  );
}
