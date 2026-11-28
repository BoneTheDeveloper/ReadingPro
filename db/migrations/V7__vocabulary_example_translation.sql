ALTER TABLE "VocabularyItem" ADD COLUMN "contextTranslation" TEXT;
-- false: the sentence came from a passage (or the user); true: the generator wrote it.
ALTER TABLE "VocabularyItem" ADD COLUMN "contextGenerated" BOOLEAN NOT NULL DEFAULT false;
