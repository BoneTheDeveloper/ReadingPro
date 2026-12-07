import { pool, type Queryable } from "@/server/lib/db";
import type { VocabularyStatus } from "@/shared/enums";
import type { ScheduleState } from "../fsrs-scheduler";

/** A full "VocabularyCard" row: one card of a word, with its schedule. */
export type CardRow = ScheduleState & {
  id: string;
  userId: string;
  itemId: string;
  ordinal: number;
  suspended: boolean;
  buriedUntil: Date | null;
  requeuedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export const CARD_COLUMN_NAMES = [
  "id", "userId", "itemId", "ordinal", "status", "dueAt", "stability", "difficulty",
  "scheduledDays", "learningSteps", "reps", "lapses", "lastReviewAt", "suspended",
  "buriedUntil", "requeuedAt", "createdAt", "updatedAt",
] as const satisfies readonly (keyof CardRow)[];

/** Every card column, optionally qualified with a table alias for joins. */
export function cardColumns(alias?: string): string {
  const prefix = alias ? `${alias}.` : "";
  return CARD_COLUMN_NAMES.map((name) => `${prefix}"${name}"`).join(", ");
}

/**
 * Gives each new word its one card. The card takes the word's save time, so
 * new cards queue in save order. A word that has its card already is left as is.
 */
export async function addCards(itemIds: string[], tx: Queryable): Promise<void> {
  if (itemIds.length === 0) return;
  await tx.query(
    `INSERT INTO "VocabularyCard" ("userId", "itemId", "ordinal", "createdAt", "dueAt")
     SELECT i."userId", i."id", 0, i."createdAt", i."createdAt"
     FROM "VocabularyItem" i
     WHERE i."id" = ANY($1::uuid[])
     ON CONFLICT ("itemId", "ordinal") DO NOTHING`,
    [itemIds],
  );
}

/** The user's cards, by word and ordinal; only those of `itemIds` when given. */
export async function listCardsForUser(
  userId: string,
  itemIds?: string[],
  db: Queryable = pool,
): Promise<CardRow[]> {
  const { rows } = await db.query<CardRow>(
    `SELECT ${cardColumns()} FROM "VocabularyCard"
     WHERE "userId" = $1 AND ($2::uuid[] IS NULL OR "itemId" = ANY($2::uuid[]))
     ORDER BY "itemId", "ordinal"`,
    [userId, itemIds ?? null],
  );
  return rows;
}

export async function findCardForUser(
  userId: string,
  id: string,
  db: Queryable = pool,
): Promise<CardRow | null> {
  const { rows } = await db.query<CardRow>(
    `SELECT ${cardColumns()} FROM "VocabularyCard" WHERE "id" = $1 AND "userId" = $2`,
    [id, userId],
  );
  return rows[0] ?? null;
}

/**
 * Reads the card and locks its row until `tx` ends, so two ratings of one card
 * cannot both read the same state. Null when the user owns no such card.
 */
export async function lockCardForUser(
  userId: string,
  id: string,
  tx: Queryable,
): Promise<CardRow | null> {
  const { rows } = await tx.query<CardRow>(
    `SELECT ${cardColumns()} FROM "VocabularyCard" WHERE "id" = $1 AND "userId" = $2 FOR UPDATE`,
    [id, userId],
  );
  return rows[0] ?? null;
}

/** Writes the scheduler's new state for the card. */
export async function updateCardSchedule(
  id: string,
  next: ScheduleState,
  db: Queryable = pool,
): Promise<void> {
  await db.query(
    `UPDATE "VocabularyCard"
     SET "status" = $2, "dueAt" = $3, "stability" = $4, "difficulty" = $5, "scheduledDays" = $6,
         "learningSteps" = $7, "reps" = $8, "lapses" = $9, "lastReviewAt" = $10, "updatedAt" = now()
     WHERE "id" = $1`,
    [
      id,
      next.status,
      next.dueAt,
      next.stability,
      next.difficulty,
      next.scheduledDays,
      next.learningSteps,
      next.reps,
      next.lapses,
      next.lastReviewAt,
    ],
  );
}

/** Writes the card's study flags; `undefined` leaves one unchanged. */
export async function updateCardFlags(
  id: string,
  flags: { suspended?: boolean; buriedUntil?: Date; requeuedAt?: Date | null },
  db: Queryable = pool,
): Promise<void> {
  await db.query(
    `UPDATE "VocabularyCard"
     SET "suspended" = COALESCE($2::boolean, "suspended"),
         "buriedUntil" = COALESCE($3::timestamptz, "buriedUntil"),
         "requeuedAt" = CASE WHEN $4::boolean THEN $5::timestamptz ELSE "requeuedAt" END,
         "updatedAt" = now()
     WHERE "id" = $1`,
    [
      id,
      flags.suspended ?? null,
      flags.buriedUntil ?? null,
      flags.requeuedAt !== undefined,
      flags.requeuedAt ?? null,
    ],
  );
}

/** Suspended cards are left out of the status counts and counted on their own. */
export async function countCardsByStatus(
  userId: string,
  db: Queryable = pool,
): Promise<{ status: VocabularyStatus; count: number; suspended: number }[]> {
  const { rows } = await db.query<{ status: VocabularyStatus; count: number; suspended: number }>(
    `SELECT "status", (COUNT(*) FILTER (WHERE NOT "suspended"))::int AS "count",
            (COUNT(*) FILTER (WHERE "suspended"))::int AS "suspended"
     FROM "VocabularyCard" WHERE "userId" = $1
     GROUP BY "status"`,
    [userId],
  );
  return rows;
}
