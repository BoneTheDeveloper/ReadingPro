import { pool, type Queryable } from "@/server/lib/db";
import type { PartOfSpeech } from "@/shared/enums";
import type { NoteType } from "@/shared/vocabulary/note-type";

/** A full "VocabularyItem" row: the word (an Anki note), without its cards. */
export type VocabularyItemRow = {
  id: string;
  userId: string;
  term: string;
  targetLanguage: string;
  translation: string;
  sourceLanguage: string;
  partofSpeech: PartOfSpeech;
  noteType: NoteType;
  createdAt: Date;
  updatedAt: Date;
  contextSentence: string | null;
  contextTranslation: string | null;
  contextGenerated: boolean;
  passageId: string | null;
  vocabularySetId: string;
};

const ITEM_COLUMN_NAMES = [
  "id", "userId", "term", "targetLanguage", "translation", "sourceLanguage", "partofSpeech",
  "noteType", "createdAt", "updatedAt", "contextSentence", "contextTranslation",
  "contextGenerated", "passageId", "vocabularySetId",
] as const satisfies readonly (keyof VocabularyItemRow)[];

/** Every item column, optionally qualified with a table alias for joins. */
export function itemColumns(alias?: string): string {
  const prefix = alias ? `${alias}.` : "";
  return ITEM_COLUMN_NAMES.map((name) => `${prefix}"${name}"`).join(", ");
}

/** Always a new item: the same term and meaning may be saved more than once. Add its card with addCards. */
export async function insertVocabularyItem(
  item: {
    userId: string;
    term: string;
    translation: string;
    sourceLanguage: string;
    targetLanguage: string;
    partofSpeech: PartOfSpeech;
    contextSentence: string | null;
    passageId: string | null;
    vocabularySetId: string;
    noteType: NoteType;
  },
  db: Queryable = pool,
): Promise<VocabularyItemRow> {
  const { rows } = await db.query<VocabularyItemRow>(
    `INSERT INTO "VocabularyItem" ("userId", "term", "translation", "sourceLanguage",
       "targetLanguage", "partofSpeech", "contextSentence", "passageId", "vocabularySetId",
       "noteType")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING ${itemColumns()}`,
    [
      item.userId,
      item.term,
      item.translation,
      item.sourceLanguage,
      item.targetLanguage,
      item.partofSpeech,
      item.contextSentence,
      item.passageId,
      item.vocabularySetId,
      item.noteType,
    ],
  );
  return rows[0];
}

/**
 * Inserts many new words at once and returns their ids. Their save times are a
 * millisecond apart in list order, so new cards are studied in the order given.
 * Add their cards with addCards.
 */
export async function insertVocabularyItems(
  userId: string,
  items: Array<{
    term: string;
    translation: string;
    partofSpeech: PartOfSpeech;
    contextSentence: string | null;
    vocabularySetId: string;
    noteType: NoteType;
  }>,
  db: Queryable = pool,
): Promise<string[]> {
  if (items.length === 0) return [];
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO "VocabularyItem" ("userId", "term", "translation", "partofSpeech",
       "contextSentence", "vocabularySetId", "noteType", "sourceLanguage",
       "targetLanguage", "createdAt")
     SELECT $1, t.term, t.translation, t.pos::"PartOfSpeech", t.sentence, t.set_id, t.note_type,
            'en', 'vi',
            now() - (cardinality($2::text[]) - t.position) * interval '1 millisecond'
     FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::uuid[], $7::text[])
          WITH ORDINALITY AS t(term, translation, pos, sentence, set_id, note_type, position)
     RETURNING "id"`,
    [
      userId,
      items.map((i) => i.term),
      items.map((i) => i.translation),
      items.map((i) => i.partofSpeech),
      items.map((i) => i.contextSentence),
      items.map((i) => i.vocabularySetId),
      items.map((i) => i.noteType),
    ],
  );
  return rows.map((row) => row.id);
}

/**
 * Fills what the word still lacks: a part of speech when it is "other", and an
 * example only when it has no sentence.
 */
export async function applyGeneratedDetails(
  userId: string,
  item: {
    id: string;
    partofSpeech: PartOfSpeech;
    contextSentence?: string;
    contextTranslation?: string;
  },
  db: Queryable = pool,
): Promise<void> {
  await db.query(
    `UPDATE "VocabularyItem"
     SET "partofSpeech" = CASE WHEN "partofSpeech" = 'OTHER' THEN $3::"PartOfSpeech" ELSE "partofSpeech" END,
         "contextSentence" = COALESCE("contextSentence", $4),
         "contextTranslation" = CASE WHEN "contextSentence" IS NULL AND $4::text IS NOT NULL
                                     THEN $5 ELSE "contextTranslation" END,
         "contextGenerated" = "contextGenerated" OR ("contextSentence" IS NULL AND $4::text IS NOT NULL),
         "updatedAt" = now()
     WHERE "userId" = $1 AND "id" = $2`,
    [userId, item.id, item.partofSpeech, item.contextSentence ?? null, item.contextTranslation ?? null],
  );
}

/** Every term and translation the user has saved. */
export async function listTermTranslationPairs(
  userId: string,
  db: Queryable = pool,
): Promise<{ term: string; translation: string }[]> {
  const { rows } = await db.query<{ term: string; translation: string }>(
    `SELECT "term", "translation" FROM "VocabularyItem" WHERE "userId" = $1`,
    [userId],
  );
  return rows;
}

/** The user's words with this term and translation, oldest saved first. */
export async function findItemsByTermAndTranslation(
  userId: string,
  term: string,
  translation: string,
  db: Queryable = pool,
): Promise<VocabularyItemRow[]> {
  const { rows } = await db.query<VocabularyItemRow>(
    `SELECT ${itemColumns()} FROM "VocabularyItem"
     WHERE "userId" = $1 AND "term" = $2 AND "translation" = $3
     ORDER BY "createdAt" ASC`,
    [userId, term, translation],
  );
  return rows;
}

export async function listVocabularyItemsForUser(
  userId: string,
  db: Queryable = pool,
): Promise<VocabularyItemRow[]> {
  const { rows } = await db.query<VocabularyItemRow>(
    `SELECT ${itemColumns()} FROM "VocabularyItem" WHERE "userId" = $1 ORDER BY "createdAt" DESC`,
    [userId],
  );
  return rows;
}

/** False when the user owns no word with this id. */
export async function deleteVocabularyItem(
  userId: string,
  id: string,
  db: Queryable = pool,
): Promise<boolean> {
  const { rowCount } = await db.query(
    `DELETE FROM "VocabularyItem" WHERE "id" = $1 AND "userId" = $2`,
    [id, userId],
  );
  return rowCount === 1;
}

export async function findItemForUser(
  userId: string,
  id: string,
  db: Queryable = pool,
): Promise<VocabularyItemRow | null> {
  const { rows } = await db.query<VocabularyItemRow>(
    `SELECT ${itemColumns()} FROM "VocabularyItem" WHERE "id" = $1 AND "userId" = $2`,
    [id, userId],
  );
  return rows[0] ?? null;
}

/**
 * Edits the user-owned fields; `undefined` leaves a field unchanged and a null
 * `contextSentence` removes it. A changed sentence is the user's own, so it
 * loses the generator's translation and mark. Null when the user owns no word
 * with this id.
 */
export async function updateVocabularyItem(
  userId: string,
  id: string,
  fields: {
    term?: string;
    translation?: string;
    partofSpeech?: PartOfSpeech;
    contextSentence?: string | null;
    vocabularySetId?: string;
    noteType?: NoteType;
  },
  db: Queryable = pool,
): Promise<VocabularyItemRow | null> {
  const { rows } = await db.query<VocabularyItemRow>(
    `UPDATE "VocabularyItem"
     SET "term" = COALESCE($3, "term"),
         "translation" = COALESCE($4, "translation"),
         "partofSpeech" = COALESCE($5::"PartOfSpeech", "partofSpeech"),
         "contextSentence" = CASE WHEN $6::boolean THEN $7 ELSE "contextSentence" END,
         "contextTranslation" = CASE WHEN $6::boolean AND "contextSentence" IS DISTINCT FROM $7
                                     THEN NULL ELSE "contextTranslation" END,
         "contextGenerated" = "contextGenerated"
                              AND NOT ($6::boolean AND "contextSentence" IS DISTINCT FROM $7),
         "vocabularySetId" = COALESCE($8::uuid, "vocabularySetId"),
         "noteType" = COALESCE($9, "noteType"),
         "updatedAt" = now()
     WHERE "id" = $1 AND "userId" = $2
     RETURNING ${itemColumns()}`,
    [
      id,
      userId,
      fields.term ?? null,
      fields.translation ?? null,
      fields.partofSpeech ?? null,
      fields.contextSentence !== undefined,
      fields.contextSentence ?? null,
      fields.vocabularySetId ?? null,
      fields.noteType ?? null,
    ],
  );
  return rows[0] ?? null;
}
