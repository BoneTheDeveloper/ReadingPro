/* Snapshots are taken and restored inside the database, so every column comes
   back exactly as it was, whatever its type. */
import { pool, type Queryable } from "@/server/lib/db";
import type { UndoAction } from "@/shared/vocabulary/review-schema";
import { ITEM_COLUMN_NAMES, itemColumns } from "../items/vocabulary-item-repository";

export type UndoEntry = {
  id: string;
  vocabularyItemId: string;
  action: UndoAction;
  reviewLogId: string | null;
};

/** Keeps the card as it is now, before `action` changes it. A delete keeps its history too. */
export async function insertUndoSnapshot(
  entry: {
    sessionId: string;
    userId: string;
    vocabularyItemId: string;
    action: UndoAction;
    reviewLogId?: string;
  },
  tx: Queryable,
): Promise<string> {
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO "ReviewUndo"
       ("sessionId", "userId", "vocabularyItemId", "action", "reviewLogId", "itemBefore", "logsBefore")
     SELECT $1, $2, i."id", $4, $5, to_jsonb(i),
            CASE WHEN $4 = 'delete' THEN (
              SELECT jsonb_agg(to_jsonb(l)) FROM "ReviewLog" l WHERE l."vocabularyItemId" = i."id"
            ) END
     FROM "VocabularyItem" i WHERE i."id" = $3 AND i."userId" = $2
     RETURNING "id"`,
    [entry.sessionId, entry.userId, entry.vocabularyItemId, entry.action, entry.reviewLogId ?? null],
  );
  return rows[0].id;
}

/** Notes what the action left behind, to notice a later change made elsewhere. */
export async function stampUndo(id: string, tx: Queryable): Promise<void> {
  await tx.query(
    `UPDATE "ReviewUndo" u SET "itemUpdatedAt" = i."updatedAt"
     FROM "VocabularyItem" i WHERE u."id" = $1 AND i."id" = u."vocabularyItemId"`,
    [id],
  );
}

export async function findLatestUndo(sessionId: string, tx: Queryable): Promise<UndoEntry | null> {
  const { rows } = await tx.query<UndoEntry>(
    `SELECT "id", "vocabularyItemId", "action", "reviewLogId" FROM "ReviewUndo"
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
  const source = `"ReviewUndo" u, jsonb_populate_record(NULL::"VocabularyItem", u."itemBefore") s`;

  if (entry.action === "delete") {
    const { rowCount } = await tx.query(
      `INSERT INTO "VocabularyItem" (${itemColumns()})
       SELECT ${itemColumns("s")} FROM ${source}
       WHERE u."id" = $1
         AND EXISTS (SELECT 1 FROM "VocabularySet" d WHERE d."id" = s."vocabularySetId")
       ON CONFLICT ("id") DO NOTHING`,
      [entry.id],
    );
    if (rowCount !== 1) return false;
    await tx.query(
      `INSERT INTO "ReviewLog"
       SELECT l.* FROM "ReviewUndo" u,
              jsonb_populate_recordset(NULL::"ReviewLog", COALESCE(u."logsBefore", '[]')) l
       WHERE u."id" = $1`,
      [entry.id],
    );
    return true;
  }

  const columns = ITEM_COLUMN_NAMES.filter((name) => name !== "id");
  const { rowCount } = await tx.query(
    `UPDATE "VocabularyItem" i
     SET ${columns.map((name) => `"${name}" = s."${name}"`).join(", ")}
     FROM ${source}
     WHERE u."id" = $1 AND i."id" = u."vocabularyItemId" AND i."updatedAt" = u."itemUpdatedAt"
       AND EXISTS (SELECT 1 FROM "VocabularySet" d WHERE d."id" = s."vocabularySetId")`,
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
