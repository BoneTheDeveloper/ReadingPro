ALTER TABLE "VocabularySet" ADD COLUMN "parentId" UUID;
ALTER TABLE "VocabularySet" ADD CONSTRAINT "VocabularySet_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "VocabularySet"("id") ON DELETE CASCADE;
CREATE INDEX "VocabularySet_parentId_idx" ON "VocabularySet"("parentId");

-- Names are unique among siblings, like Anki's "Parent::Child".
DROP INDEX "VocabularySet_userId_name_key";

-- "::" now separates the names of a path, so an existing name cannot hold it,
-- nor a colon at either end. A rewritten name that is taken gets part of its id.
WITH cleaned AS (
  SELECT "id", "userId", "name",
         COALESCE(NULLIF(btrim(regexp_replace("name", ':{2,}', ' - ', 'g'), ': '), ''), 'Bộ') AS "clean"
  FROM "VocabularySet"
), ranked AS (
  SELECT "id", "name", "clean",
         row_number() OVER (PARTITION BY "userId", "clean" ORDER BY ("name" = "clean") DESC, "id") AS "position"
  FROM cleaned
)
UPDATE "VocabularySet" s
SET "name" = CASE WHEN r."position" = 1 THEN left(r."clean", 60)
                  ELSE left(r."clean", 51) || ' ' || left(r."id"::text, 8) END
FROM ranked r
WHERE s."id" = r."id" AND r."name" <> r."clean";
-- NULLS NOT DISTINCT so root names collide too, and the index stays a plain
-- column target usable by ON CONFLICT.
CREATE UNIQUE INDEX "VocabularySet_userId_parentId_name_key"
  ON "VocabularySet"("userId", "parentId", "name") NULLS NOT DISTINCT;

-- The default deck stays at the top level.
ALTER TABLE "VocabularySet" ADD CONSTRAINT "VocabularySet_default_is_root"
  CHECK (NOT "isDefault" OR "parentId" IS NULL);

-- The same word and meaning may be saved more than once; the app warns instead.
DROP INDEX "VocabularyItem_userId_term_translation_key";
CREATE INDEX "VocabularyItem_userId_term_idx" ON "VocabularyItem"("userId", "term");

-- Duplicates are separate items now, so the merge counter has no meaning.
ALTER TABLE "VocabularyItem" DROP COLUMN "savedCount";
