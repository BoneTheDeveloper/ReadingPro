-- Decks are one level again. A nested deck is renamed "Parent - Child"; a name
-- already taken by the same user gets " 2", " 3", ... Every word stays in its deck.
DO $$
DECLARE
  deck RECORD;
  candidate TEXT;
  suffix INTEGER;
BEGIN
  CREATE TEMPORARY TABLE nested_deck ON COMMIT DROP AS
  WITH RECURSIVE tree AS (
    SELECT "id", "userId", "name"::text AS "path", 0 AS "depth"
    FROM "VocabularySet" WHERE "parentId" IS NULL
    UNION ALL
    SELECT s."id", s."userId", tree."path" || ' - ' || s."name", tree."depth" + 1
    FROM "VocabularySet" s JOIN tree ON s."parentId" = tree."id"
  )
  SELECT * FROM tree WHERE "depth" > 0;

  -- The old index is per parent; the rename must be checked against every deck.
  FOR deck IN SELECT * FROM nested_deck ORDER BY "depth", "path", "id" LOOP
    candidate := btrim(left(deck."path", 60));
    suffix := 2;
    WHILE EXISTS (
      SELECT 1 FROM "VocabularySet"
      WHERE "userId" = deck."userId" AND "name" = candidate AND "id" <> deck."id"
    ) LOOP
      candidate := btrim(left(deck."path", 60 - length(' ' || suffix))) || ' ' || suffix;
      suffix := suffix + 1;
    END LOOP;
    -- Lift the deck to the top level in the same statement so its new name
    -- never collides with a former sibling.
    UPDATE "VocabularySet" SET "name" = candidate, "parentId" = NULL WHERE "id" = deck."id";
  END LOOP;
END $$;

ALTER TABLE "VocabularySet" DROP CONSTRAINT "VocabularySet_default_is_root";
DROP INDEX "VocabularySet_userId_parentId_name_key";
DROP INDEX "VocabularySet_parentId_idx";
ALTER TABLE "VocabularySet" DROP CONSTRAINT "VocabularySet_parentId_fkey";
ALTER TABLE "VocabularySet" DROP COLUMN "parentId";
CREATE UNIQUE INDEX "VocabularySet_userId_name_key" ON "VocabularySet"("userId", "name");

-- Study settings are one set per user. The default deck's new-word limit carries over.
ALTER TABLE "User"
  ADD COLUMN "dailyNewLimit" INTEGER NOT NULL DEFAULT 10
    CHECK ("dailyNewLimit" BETWEEN 0 AND 999),
  ADD COLUMN "dailyReviewLimit" INTEGER NOT NULL DEFAULT 200
    CHECK ("dailyReviewLimit" BETWEEN 0 AND 9999),
  ADD COLUMN "newCardOrder" TEXT NOT NULL DEFAULT 'saved'
    CHECK ("newCardOrder" IN ('saved', 'random')),
  ADD COLUMN "studyOrder" TEXT NOT NULL DEFAULT 'reviewFirst'
    CHECK ("studyOrder" IN ('reviewFirst', 'newFirst', 'mixed')),
  ADD COLUMN "autoSpeak" BOOLEAN NOT NULL DEFAULT false;

UPDATE "User" u
SET "dailyNewLimit" = LEAST(GREATEST(s."dailyNewLimit", 0), 999)
FROM "VocabularySet" s
WHERE s."userId" = u."id" AND s."isDefault";

ALTER TABLE "VocabularySet" DROP COLUMN "dailyNewLimit";

-- The app offers three review levels; older values move to the nearest one.
UPDATE "User" SET "desiredRetention" = CASE
  WHEN "desiredRetention" < 0.875 THEN 0.85
  WHEN "desiredRetention" < 0.925 THEN 0.9
  ELSE 0.95
END;
ALTER TABLE "User" ADD CONSTRAINT "User_desiredRetention_level"
  CHECK ("desiredRetention" IN (0.85, 0.9, 0.95));

-- suspended: left out of study until switched back on.
-- buriedUntil: left out of study until that moment.
-- requeuedAt: place in the new-card queue after a reset; NULL means by creation date.
ALTER TABLE "VocabularyItem"
  ADD COLUMN "suspended" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "buriedUntil" TIMESTAMPTZ(3),
  ADD COLUMN "requeuedAt" TIMESTAMPTZ(3);
CREATE INDEX "VocabularyItem_userId_createdAt_idx" ON "VocabularyItem"("userId", "createdAt");

-- What a study action changed, so the session can take it back.
CREATE TABLE "ReviewUndo" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "sessionId" UUID NOT NULL,
  "userId" TEXT NOT NULL,
  -- No foreign key: a delete must be undoable.
  "vocabularyItemId" UUID NOT NULL,
  "action" TEXT NOT NULL CHECK ("action" IN ('rate', 'bury', 'suspend', 'due', 'reset', 'delete')),
  "itemBefore" JSONB NOT NULL,
  "logsBefore" JSONB,
  "reviewLogId" UUID,
  "itemUpdatedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT "ReviewUndo_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ReviewUndo_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "ReviewSession"("id") ON DELETE CASCADE
);
CREATE INDEX "ReviewUndo_sessionId_createdAt_idx" ON "ReviewUndo"("sessionId", "createdAt" DESC);
