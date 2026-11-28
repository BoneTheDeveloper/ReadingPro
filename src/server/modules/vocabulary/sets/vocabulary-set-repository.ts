import { pool, type Queryable } from "@/server/lib/db";
import { itemColumns, type VocabularyItemRow } from "../items/vocabulary-item-repository";

export type SetRow = {
  id: string;
  name: string;
  parentId: string | null;
  isDefault: boolean;
  dailyNewLimit: number;
  createdAt: Date;
};

const SET_COLUMN_NAMES = ["id", "name", "parentId", "isDefault", "dailyNewLimit", "createdAt"];
const setColumns = (alias?: string) =>
  SET_COLUMN_NAMES.map((name) => `${alias ? `${alias}.` : ""}"${name}"`).join(", ");
const SET_COLUMNS = setColumns();

export type SetTreeRow = SetRow & { path: string };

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
     ON CONFLICT ("userId", "parentId", "name") DO UPDATE SET "isDefault" = true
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

export async function listSetsForUser(userId: string, db: Queryable = pool): Promise<SetRow[]> {
  const { rows } = await db.query<SetRow>(
    `SELECT ${SET_COLUMNS} FROM "VocabularySet" WHERE "userId" = $1`,
    [userId],
  );
  return rows;
}

/** Every set with its path, depth-first: the default set first, then siblings by name. */
export async function listSetTree(userId: string, db: Queryable = pool): Promise<SetTreeRow[]> {
  const { rows } = await db.query<SetTreeRow>(
    `WITH RECURSIVE tree AS (
       SELECT ${SET_COLUMNS}, "name"::text AS "path",
              ARRAY[CASE WHEN "isDefault" THEN '0' ELSE '1' END, lower("name"), "id"::text] AS "sortKey"
       FROM "VocabularySet" WHERE "userId" = $1 AND "parentId" IS NULL
       UNION ALL
       SELECT ${setColumns("s")}, tree."path" || '::' || s."name",
              tree."sortKey" || ARRAY['1', lower(s."name"), s."id"::text]
       FROM "VocabularySet" s JOIN tree ON s."parentId" = tree."id"
     )
     SELECT ${SET_COLUMNS}, "path" FROM tree ORDER BY "sortKey"`,
    [userId],
  );
  return rows;
}

/** The id of the set and of every set below it; empty when the user owns no such set. */
export async function listDescendantIds(
  userId: string,
  setId: string,
  db: Queryable = pool,
): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `WITH RECURSIVE subtree AS (
       SELECT "id" FROM "VocabularySet" WHERE "userId" = $1 AND "id" = $2
       UNION
       SELECT s."id" FROM "VocabularySet" s JOIN subtree ON s."parentId" = subtree."id"
     )
     SELECT "id" FROM subtree`,
    [userId, setId],
  );
  return rows.map((row) => row.id);
}

/** Throws a unique violation when a sibling already has this name. */
export async function createSet(
  userId: string,
  name: string,
  parentId: string | null,
  db: Queryable = pool,
): Promise<SetRow> {
  const { rows } = await db.query<SetRow>(
    `INSERT INTO "VocabularySet" ("userId", "name", "parentId") VALUES ($1, $2, $3)
     RETURNING ${SET_COLUMNS}`,
    [userId, name, parentId],
  );
  return rows[0];
}

/** The user's set of this name under `parentId`, made when there is none. */
export async function findOrCreateSet(
  userId: string,
  name: string,
  parentId: string | null,
  db: Queryable = pool,
): Promise<{ id: string; created: boolean }> {
  const inserted = await db.query<{ id: string }>(
    `INSERT INTO "VocabularySet" ("userId", "name", "parentId") VALUES ($1, $2, $3)
     ON CONFLICT ("userId", "parentId", "name") DO NOTHING RETURNING "id"`,
    [userId, name, parentId],
  );
  if (inserted.rows[0]) return { id: inserted.rows[0].id, created: true };

  const { rows } = await db.query<{ id: string }>(
    `SELECT "id" FROM "VocabularySet"
     WHERE "userId" = $1 AND "name" = $2 AND "parentId" IS NOT DISTINCT FROM $3::uuid`,
    [userId, name, parentId],
  );
  return { id: rows[0].id, created: false };
}

/**
 * `undefined` leaves a field unchanged; a null `parentId` moves the set to the
 * top level. Null when the user owns no set with this id. Throws a unique
 * violation when a sibling already has the name.
 */
export async function updateSet(
  userId: string,
  id: string,
  fields: { name?: string; dailyNewLimit?: number; parentId?: string | null },
  db: Queryable = pool,
): Promise<SetRow | null> {
  const { rows } = await db.query<SetRow>(
    `UPDATE "VocabularySet"
     SET "name" = COALESCE($3, "name"), "dailyNewLimit" = COALESCE($4::int, "dailyNewLimit"),
         "parentId" = CASE WHEN $5::boolean THEN $6::uuid ELSE "parentId" END
     WHERE "id" = $1 AND "userId" = $2
     RETURNING ${SET_COLUMNS}`,
    [
      id,
      userId,
      fields.name ?? null,
      fields.dailyNewLimit ?? null,
      fields.parentId !== undefined,
      fields.parentId ?? null,
    ],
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

/** Removes the set and, by cascade, the sets below it. Their words must be gone first. */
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

/** Studied words of the set that are due at `now`, oldest due first. */
export async function listDueItemIdsInSet(
  userId: string,
  setId: string,
  now: Date,
  limit: number,
  db: Queryable = pool,
): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT "id" FROM "VocabularyItem"
     WHERE "userId" = $1 AND "vocabularySetId" = $2 AND "status" <> 'NEW' AND "dueAt" <= $3
     ORDER BY "dueAt" ASC
     LIMIT $4`,
    [userId, setId, now, limit],
  );
  return rows.map((row) => row.id);
}

/** Never-studied words of the set, oldest saved first. */
export async function listNewItemIdsInSet(
  userId: string,
  setId: string,
  limit: number,
  db: Queryable = pool,
): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT "id" FROM "VocabularyItem"
     WHERE "userId" = $1 AND "vocabularySetId" = $2 AND "status" = 'NEW'
     ORDER BY "createdAt" ASC
     LIMIT $3`,
    [userId, setId, limit],
  );
  return rows.map((row) => row.id);
}
