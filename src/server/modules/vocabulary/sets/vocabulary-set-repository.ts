import { pool, type Queryable } from "@/server/lib/db";
import type { NoteType } from "@/shared/vocabulary/note-type";
import { itemColumns, type VocabularyItemRow } from "../items/vocabulary-item-repository";

export type SetRow = {
  id: string;
  name: string;
  isDefault: boolean;
  defaultNoteType: NoteType;
  createdAt: Date;
};

const SET_COLUMNS = `"id", "name", "isDefault", "defaultNoteType", "createdAt"`;

export async function findDefaultSetId(userId: string, db: Queryable = pool): Promise<string | null> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT "id" FROM "VocabularySet" WHERE "userId" = $1 AND "isDefault" LIMIT 1`,
    [userId],
  );
  return rows[0]?.id ?? null;
}

/** Creates the default set, or makes the user's set of that name the default one. */
export async function upsertDefaultSet(
  userId: string,
  name: string,
  db: Queryable = pool,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "VocabularySet" ("userId", "name", "isDefault") VALUES ($1, $2, true)
     ON CONFLICT ("userId", "name") DO UPDATE SET "isDefault" = true
     RETURNING "id"`,
    [userId, name],
  );
  return rows[0].id;
}

export async function findSetForUser(
  userId: string,
  id: string,
  db: Queryable = pool,
): Promise<SetRow | null> {
  const { rows } = await db.query<SetRow>(
    `SELECT ${SET_COLUMNS} FROM "VocabularySet" WHERE "id" = $1 AND "userId" = $2`,
    [id, userId],
  );
  return rows[0] ?? null;
}

/** The default set first, then the others by name. */
export async function listSetsForUser(userId: string, db: Queryable = pool): Promise<SetRow[]> {
  const { rows } = await db.query<SetRow>(
    `SELECT ${SET_COLUMNS} FROM "VocabularySet" WHERE "userId" = $1
     ORDER BY "isDefault" DESC, lower("name"), "id"`,
    [userId],
  );
  return rows;
}

/** Throws a unique violation when the user already has a set of this name. */
export async function createSet(
  userId: string,
  name: string,
  defaultNoteType: NoteType | undefined,
  db: Queryable = pool,
): Promise<SetRow> {
  const { rows } = await db.query<SetRow>(
    `INSERT INTO "VocabularySet" ("userId", "name", "defaultNoteType")
     VALUES ($1, $2, COALESCE($3, 'basic')) RETURNING ${SET_COLUMNS}`,
    [userId, name, defaultNoteType ?? null],
  );
  return rows[0];
}

/** The user's set of this name, made when there is none. */
export async function findOrCreateSet(
  userId: string,
  name: string,
  db: Queryable = pool,
): Promise<{ id: string; created: boolean }> {
  const inserted = await db.query<{ id: string }>(
    `INSERT INTO "VocabularySet" ("userId", "name") VALUES ($1, $2)
     ON CONFLICT ("userId", "name") DO NOTHING RETURNING "id"`,
    [userId, name],
  );
  if (inserted.rows[0]) return { id: inserted.rows[0].id, created: true };

  const { rows } = await db.query<{ id: string }>(
    `SELECT "id" FROM "VocabularySet" WHERE "userId" = $1 AND "name" = $2`,
    [userId, name],
  );
  return { id: rows[0].id, created: false };
}

/**
 * `undefined` leaves a field unchanged. Null when the user owns no set with
 * this id. Throws a unique violation on a taken name.
 */
export async function updateSet(
  userId: string,
  id: string,
  fields: { name?: string; defaultNoteType?: NoteType },
  db: Queryable = pool,
): Promise<SetRow | null> {
  const { rows } = await db.query<SetRow>(
    `UPDATE "VocabularySet"
     SET "name" = COALESCE($3, "name"), "defaultNoteType" = COALESCE($4, "defaultNoteType")
     WHERE "id" = $1 AND "userId" = $2
     RETURNING ${SET_COLUMNS}`,
    [id, userId, fields.name ?? null, fields.defaultNoteType ?? null],
  );
  return rows[0] ?? null;
}

/**
 * Locks the sets until `tx` ends, so no word can be filed into them meanwhile,
 * then removes their words. Returns how many words went.
 */
export async function deleteItemsInSets(
  userId: string,
  setIds: string[],
  tx: Queryable,
): Promise<number> {
  await tx.query(`SELECT 1 FROM "VocabularySet" WHERE "id" = ANY($1::uuid[]) FOR UPDATE`, [setIds]);
  const { rowCount } = await tx.query(
    `DELETE FROM "VocabularyItem" WHERE "userId" = $1 AND "vocabularySetId" = ANY($2::uuid[])`,
    [userId, setIds],
  );
  return rowCount ?? 0;
}

/**
 * Hands the default role to the user's oldest set. False when the user has none.
 * Call only while the user has no default set.
 */
export async function promoteOldestSet(userId: string, db: Queryable = pool): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE "VocabularySet" SET "isDefault" = true
     WHERE "id" = (SELECT "id" FROM "VocabularySet" WHERE "userId" = $1
                   ORDER BY "createdAt", "id" LIMIT 1)`,
    [userId],
  );
  return rowCount === 1;
}

/** Removes the set. Its words must be gone first. */
export async function deleteSet(userId: string, id: string, db: Queryable = pool): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM "VocabularySet" WHERE "id" = $1 AND "userId" = $2`,
    [id, userId],
  );
  return rowCount === 1;
}

/** Files the user's words with these ids into `setId`. */
export async function moveItemsToSet(
  userId: string,
  itemIds: string[],
  setId: string,
  db: Queryable = pool,
): Promise<void> {
  if (itemIds.length === 0) return;
  await db.query(
    `UPDATE "VocabularyItem" SET "vocabularySetId" = $3, "updatedAt" = now()
     WHERE "userId" = $1 AND "id" = ANY($2::uuid[])`,
    [userId, itemIds, setId],
  );
}

/** Moves one word of the user from `fromSetId` into `toSetId`. */
export async function moveItemBetweenSets(
  userId: string,
  itemId: string,
  fromSetId: string,
  toSetId: string,
  db: Queryable = pool,
): Promise<void> {
  await db.query(
    `UPDATE "VocabularyItem" SET "vocabularySetId" = $4, "updatedAt" = now()
     WHERE "userId" = $1 AND "id" = $2 AND "vocabularySetId" = $3`,
    [userId, itemId, fromSetId, toSetId],
  );
}

/** How many of these ids are the user's words. */
export async function countOwnedItems(
  userId: string,
  itemIds: string[],
  db: Queryable = pool,
): Promise<number> {
  if (itemIds.length === 0) return 0;
  const { rows } = await db.query<{ count: number }>(
    `SELECT COUNT(*)::int AS "count" FROM "VocabularyItem"
     WHERE "userId" = $1 AND "id" = ANY($2::uuid[])`,
    [userId, itemIds],
  );
  return rows[0].count;
}

/** The words of these sets, newest first. */
export async function listItemsInSets(
  userId: string,
  setIds: string[],
  db: Queryable = pool,
): Promise<VocabularyItemRow[]> {
  if (setIds.length === 0) return [];
  const { rows } = await db.query<VocabularyItemRow>(
    `SELECT ${itemColumns()} FROM "VocabularyItem"
     WHERE "userId" = $1 AND "vocabularySetId" = ANY($2::uuid[])
     ORDER BY "createdAt" DESC`,
    [userId, setIds],
  );
  return rows;
}

/** Words of the set with a studied card due at `now` and not suspended, soonest due first. */
export async function listDueItemIdsInSet(
  userId: string,
  setId: string,
  now: Date,
  limit: number,
  db: Queryable = pool,
): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT i."id" FROM "VocabularyItem" i JOIN "VocabularyCard" c ON c."itemId" = i."id"
     WHERE i."userId" = $1 AND i."vocabularySetId" = $2 AND c."status" <> 'NEW' AND c."dueAt" <= $3
       AND NOT c."suspended"
     GROUP BY i."id"
     ORDER BY min(c."dueAt") ASC
     LIMIT $4`,
    [userId, setId, now, limit],
  );
  return rows.map((row) => row.id);
}

/** Words of the set never studied on any card and not suspended, oldest saved first. */
export async function listNewItemIdsInSet(
  userId: string,
  setId: string,
  limit: number,
  db: Queryable = pool,
): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT i."id" FROM "VocabularyItem" i JOIN "VocabularyCard" c ON c."itemId" = i."id"
     WHERE i."userId" = $1 AND i."vocabularySetId" = $2
     GROUP BY i."id"
     HAVING bool_and(c."status" = 'NEW') AND NOT bool_and(c."suspended")
     ORDER BY i."createdAt" ASC
     LIMIT $3`,
    [userId, setId, limit],
  );
  return rows.map((row) => row.id);
}

/** Gives these words of the user one note type; each keeps its card and schedule. */
export async function setItemsNoteType(
  userId: string,
  itemIds: string[],
  noteType: NoteType,
  db: Queryable = pool,
): Promise<void> {
  if (itemIds.length === 0) return;
  await db.query(
    `UPDATE "VocabularyItem" SET "noteType" = $3, "updatedAt" = now()
     WHERE "userId" = $1 AND "id" = ANY($2::uuid[]) AND "noteType" <> $3`,
    [userId, itemIds, noteType],
  );
}
