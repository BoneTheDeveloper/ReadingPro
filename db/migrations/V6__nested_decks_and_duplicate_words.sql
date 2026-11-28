ALTER TABLE "VocabularySet" ADD COLUMN "parentId" UUID;
ALTER TABLE "VocabularySet" ADD CONSTRAINT "VocabularySet_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "VocabularySet"("id") ON DELETE CASCADE;
CREATE INDEX "VocabularySet_parentId_idx" ON "VocabularySet"("parentId");

-- Names are unique among siblings, like Anki's "Parent::Child".
DROP INDEX "VocabularySet_userId_name_key";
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
