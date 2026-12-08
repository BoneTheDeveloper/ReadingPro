-- AI review quizzes. A quiz is saved as PENDING with the words the server
-- picked, written by a background workflow, then taken at the learner's pace:
-- "progress" holds the answers so far, "appliedAt" when the missed words were
-- sent back to relearning.
CREATE TABLE "VocabularyQuiz" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "vocabularySetId" UUID,
    "filters" TEXT[] NOT NULL,
    "status" "ProcessingStatus" NOT NULL DEFAULT 'PENDING',
    -- The picked words with their question type; the input of the workflow.
    "words" JSONB NOT NULL,
    -- { questions: [...] } once COMPLETED.
    "content" JSONB,
    -- { answers: number[] }: the option chosen for each question, in order.
    "progress" JSONB,
    "appliedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VocabularyQuiz_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VocabularyQuiz_userId_createdAt_idx" ON "VocabularyQuiz"("userId", "createdAt");

ALTER TABLE "VocabularyQuiz" ADD CONSTRAINT "VocabularyQuiz_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Deleting a deck keeps its quizzes; they then read as "all decks".
ALTER TABLE "VocabularyQuiz" ADD CONSTRAINT "VocabularyQuiz_vocabularySetId_fkey"
    FOREIGN KEY ("vocabularySetId") REFERENCES "VocabularySet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
