/* Snapshots are taken and restored inside the database, so every column comes
   back exactly as it was, whatever its type. */
import { pool, type Queryable } from "@/server/lib/db";
import type { UndoAction } from "@/shared/vocabulary/review-schema";
import { CARD_COLUMN_NAMES, cardColumns } from "../cards/vocabulary-card-repository";
import { itemColumns } from "../items/vocabulary-item-repository";

export type UndoEntry = {
  id: string;
  /** The card the session showed; after a delete, the one to show again. */
  cardId: string;
  action: UndoAction;
  reviewLogId: string | null;
};

/** Keeps the card as it is now, before `action` changes it. */
export async function insertUndoSnapshot(
  entry: {
    sessionId: string;
    userId: string;
    cardId: string;
    action: Exclude<UndoAction, "delete">;
    reviewLogId?: string;
  },
  tx: Queryable,
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO "ReviewUndo"
       ("sessionId", "userId", "vocabularyItemId", "cardId", "action", "reviewLogId", "cardsBefore")
     SELECT $1, $2, c."itemId", c."id", $4, $5, jsonb_build_array(to_jsonb(c))
     FROM "VocabularyCard" c WHERE c."id" = $3 AND c."userId" = $2
     RETURNING "id"`,
    [entry.sessionId, entry.userId, entry.cardId, entry.action, entry.reviewLogId ?? null],
  );
  return rows[0].id;
}

/**
 * Keeps the word, all its cards and their history before it is deleted.
 * `cardId` is the card to show again on undo; the word's first card when absent.
 */
export async function insertDeleteSnapshot(
  entry: { sessionId: string; userId: string; itemId: string; cardId?: string },
  tx: Queryable,
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO "ReviewUndo"
       ("sessionId", "userId", "vocabularyItemId", "cardId", "action", "itemBefore", "cardsBefore",
        "logsBefore")
     SELECT $1, $2, i."id",
            COALESCE((SELECT c."id" FROM "VocabularyCard" c WHERE c."itemId" = i."id" AND c."id" = $4),
                     (SELECT c."id" FROM "VocabularyCard" c WHERE c."itemId" = i."id"
                      ORDER BY c."ordinal" LIMIT 1)),
            'delete', to_jsonb(i),
            (SELECT jsonb_agg(to_jsonb(c)) FROM "VocabularyCard" c WHERE c."itemId" = i."id"),
            (SELECT jsonb_agg(to_jsonb(l)) FROM "ReviewLog" l
             JOIN "VocabularyCard" c ON c."id" = l."cardId" WHERE c."itemId" = i."id")
     FROM "VocabularyItem" i WHERE i."id" = $3 AND i."userId" = $2
     RETURNING "id"`,
    [entry.sessionId, entry.userId, entry.itemId, entry.cardId ?? null],
  );
  return rows[0].id;
}

/** Notes what the action left behind, to notice a later change made elsewhere. */
export async function stampUndo(id: string, tx: Queryable): Promise<void> {
  await tx.query(
    `UPDATE "ReviewUndo" u SET "rowUpdatedAt" = c."updatedAt"
     FROM "VocabularyCard" c WHERE u."id" = $1 AND c."id" = u."cardId"`,
    [id],
  );
}

export async function findLatestUndo(sessionId: string, tx: Queryable): Promise<UndoEntry | null> {
  const { rows } = await tx.query<UndoEntry>(
    `SELECT "id", "cardId", "action", "reviewLogId" FROM "ReviewUndo"
     WHERE "sessionId" = $1 ORDER BY "createdAt" DESC LIMIT 1`,
    [sessionId],
  );
  return rows[0] ?? null;
}

export async function findUndoByReviewLog(
  reviewLogId: string,
  db: Queryable = pool,
): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT "id" FROM "ReviewUndo" WHERE "reviewLogId" = $1`,
    [reviewLogId],
  );
  return rows[0]?.id ?? null;
}

/**
 * Puts the card back as the snapshot has it. False when it changed since the
 * action, or, after a delete, when its set is gone.
 */
export async function restoreSnapshot(entry: UndoEntry, tx: Queryable): Promise<boolean> {
  if (entry.action === "delete") {
    const { rowCount } = await tx.query(
      `INSERT INTO "VocabularyItem" (${itemColumns()})
       SELECT ${itemColumns("s")}
       FROM "ReviewUndo" u, jsonb_populate_record(NULL::"VocabularyItem", u."itemBefore") s
       WHERE u."id" = $1
         AND EXISTS (SELECT 1 FROM "VocabularySet" d WHERE d."id" = s."vocabularySetId")
       ON CONFLICT ("id") DO NOTHING`,
      [entry.id],
    );
    if (rowCount !== 1) return false;
    await tx.query(
      `INSERT INTO "VocabularyCard" (${cardColumns()})
       SELECT ${cardColumns("c")} FROM "ReviewUndo" u,
              jsonb_populate_recordset(NULL::"VocabularyCard", COALESCE(u."cardsBefore", '[]')) c
       WHERE u."id" = $1`,
      [entry.id],
    );
    await tx.query(
      `INSERT INTO "ReviewLog"
       SELECT l.* FROM "ReviewUndo" u,
              jsonb_populate_recordset(NULL::"ReviewLog", COALESCE(u."logsBefore", '[]')) l
       WHERE u."id" = $1`,
      [entry.id],
    );
    return true;
  }

  const columns = CARD_COLUMN_NAMES.filter((name) => name !== "id");
  const { rowCount } = await tx.query(
    `UPDATE "VocabularyCard" c
     SET ${columns.map((name) => `"${name}" = s."${name}"`).join(", ")}
     FROM "ReviewUndo" u, jsonb_populate_record(NULL::"VocabularyCard", u."cardsBefore" -> 0) s
     WHERE u."id" = $1 AND c."id" = u."cardId" AND c."updatedAt" = u."rowUpdatedAt"`,
    [entry.id],
  );
  return rowCount === 1;
}

export async function deleteUndo(id: string, db: Queryable = pool): Promise<void> {
  await db.query(`DELETE FROM "ReviewUndo" WHERE "id" = $1`, [id]);
}

export async function deleteUndosOfSession(sessionId: string, db: Queryable = pool): Promise<void> {
  await db.query(`DELETE FROM "ReviewUndo" WHERE "sessionId" = $1`, [sessionId]);
}

/**
 * Drops what sessions that were never closed left behind, so a deleted word
 * does not stay stored.
 */
export async function deleteStaleUndos(userId: string, db: Queryable = pool): Promise<void> {
  await db.query(
    `DELETE FROM "ReviewUndo" WHERE "userId" = $1 AND "createdAt" < now() - interval '1 day'`,
    [userId],
  );
}

export async function deleteReviewLog(id: string, db: Queryable = pool): Promise<void> {
  await db.query(`DELETE FROM "ReviewLog" WHERE "id" = $1`, [id]);
}
