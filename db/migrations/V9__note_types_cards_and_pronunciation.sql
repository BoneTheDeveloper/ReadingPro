-- Anki's notes and cards: a word (note) has one card with its own schedule.
-- Every existing word becomes a Basic note with one card that keeps the
-- schedule, flags and review history the word had.

ALTER TABLE "VocabularySet"
  ADD COLUMN "defaultNoteType" TEXT NOT NULL DEFAULT 'basic'
    CHECK ("defaultNoteType" IN ('basic', 'basic_typing', 'cloze'));

ALTER TABLE "VocabularyItem"
  ADD COLUMN "noteType" TEXT NOT NULL DEFAULT 'basic'
    CHECK ("noteType" IN ('basic', 'basic_typing', 'cloze'));

-- A word has one card, ordinal 0, numbered as Anki numbers a note's cards. The
-- template the card shows follows from the note type.
-- status, dueAt, stability, difficulty, scheduledDays, learningSteps, reps,
-- lapses and lastReviewAt are written only by the review scheduler and the card
-- actions. Names mirror the ts-fsrs Card type.
CREATE TABLE "VocabularyCard" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "userId" TEXT NOT NULL,
  "itemId" UUID NOT NULL,
  "ordinal" SMALLINT NOT NULL CHECK ("ordinal" = 0),
  "status" "VocabularyStatus" NOT NULL DEFAULT 'NEW',
  "dueAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "stability" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "difficulty" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "scheduledDays" INTEGER NOT NULL DEFAULT 0,
  "learningSteps" INTEGER NOT NULL DEFAULT 0,
  "reps" INTEGER NOT NULL DEFAULT 0,
  "lapses" INTEGER NOT NULL DEFAULT 0,
  "lastReviewAt" TIMESTAMPTZ(3),
  -- suspended: left out of study until switched back on.
  -- buriedUntil: left out of study until that moment.
  -- requeuedAt: place in the new-card queue after a reset; NULL means by creation date.
  "suspended" BOOLEAN NOT NULL DEFAULT false,
  "buriedUntil" TIMESTAMPTZ(3),
  "requeuedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VocabularyCard_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "VocabularyCard_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VocabularyCard_itemId_fkey"
    FOREIGN KEY ("itemId") REFERENCES "VocabularyItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "VocabularyCard_itemId_ordinal_key" ON "VocabularyCard"("itemId", "ordinal");
CREATE INDEX "VocabularyCard_userId_status_idx" ON "VocabularyCard"("userId", "status");
CREATE INDEX "VocabularyCard_userId_dueAt_idx" ON "VocabularyCard"("userId", "dueAt");

INSERT INTO "VocabularyCard" ("userId", "itemId", "ordinal", "status", "dueAt", "stability",
  "difficulty", "scheduledDays", "learningSteps", "reps", "lapses", "lastReviewAt", "suspended",
  "buriedUntil", "requeuedAt", "createdAt", "updatedAt")
SELECT "userId", "id", 0, "status", "dueAt", "stability", "difficulty", "scheduledDays",
       "learningSteps", "reps", "lapses", "lastReviewAt", "suspended", "buriedUntil", "requeuedAt",
       "createdAt", "updatedAt"
FROM "VocabularyItem";

-- A rating belongs to a card now.
ALTER TABLE "ReviewLog" ADD COLUMN "cardId" UUID;
UPDATE "ReviewLog" l SET "cardId" = c."id"
FROM "VocabularyCard" c WHERE c."itemId" = l."vocabularyItemId" AND c."ordinal" = 0;
ALTER TABLE "ReviewLog" ALTER COLUMN "cardId" SET NOT NULL;
ALTER TABLE "ReviewLog" ADD CONSTRAINT "ReviewLog_cardId_fkey"
  FOREIGN KEY ("cardId") REFERENCES "VocabularyCard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "ReviewLog_cardId_reviewedAt_idx" ON "ReviewLog"("cardId", "reviewedAt");
ALTER TABLE "ReviewLog" DROP COLUMN "vocabularyItemId";

-- Undo keeps the card as it was; a delete keeps the word, its cards and their
-- history. Snapshots of the old shape cannot be restored, so they go.
DELETE FROM "ReviewUndo";
ALTER TABLE "ReviewUndo"
  ADD COLUMN "cardId" UUID,
  ADD COLUMN "cardsBefore" JSONB,
  ALTER COLUMN "itemBefore" DROP NOT NULL;
ALTER TABLE "ReviewUndo" RENAME COLUMN "itemUpdatedAt" TO "rowUpdatedAt";

ALTER TABLE "VocabularyItem"
  DROP COLUMN "status",
  DROP COLUMN "dueAt",
  DROP COLUMN "stability",
  DROP COLUMN "difficulty",
  DROP COLUMN "scheduledDays",
  DROP COLUMN "learningSteps",
  DROP COLUMN "reps",
  DROP COLUMN "lapses",
  DROP COLUMN "lastReviewAt",
  DROP COLUMN "suspended",
  DROP COLUMN "buriedUntil",
  DROP COLUMN "requeuedAt";

-- Both accents have their own button and key, so there is nothing to speak on its own.
ALTER TABLE "User" DROP COLUMN "autoSpeak";

-- UK and US pronunciations from the Free Dictionary API, keyed by the looked-up
-- term. A row with no audio and no IPA records a miss. Audio files stay on the
-- API's server (Wikimedia Commons recordings, CC BY-SA).
CREATE TABLE "Pronunciation" (
  "term" TEXT NOT NULL,
  "ukIpa" TEXT,
  "usIpa" TEXT,
  "ukAudioUrl" TEXT,
  "usAudioUrl" TEXT,
  "fetchedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Pronunciation_pkey" PRIMARY KEY ("term")
);
