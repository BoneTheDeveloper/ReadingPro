-- AI work tracking. An "AiJob" is one piece of background work a user asked
-- for (rewrite a passage, write an artifact, write a quiz); the entity row
-- keeps its own status for the UI, the job keeps why it failed and whether its
-- quota use was given back. An "AiCall" is one model request inside a job, for
-- error, usage and latency tracking. Neither stores prompts or outputs.
CREATE TABLE "AiJob" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" TEXT NOT NULL,
    -- The Passage, StudioArtifact or VocabularyQuiz the job writes.
    "entityId" UUID NOT NULL,
    "userId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempt" INTEGER NOT NULL DEFAULT 1,
    -- A stable reason such as "ai.timeout"; the message is for debugging only.
    "errorCode" TEXT,
    "errorMessage" TEXT,
    -- The metered feature the job used; null when it used none.
    "quotaFeature" TEXT,
    "quotaRefunded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMPTZ(3),
    "finishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "AiJob_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AiJob_kind_check" CHECK ("kind" IN ('PASSAGE', 'ARTIFACT', 'QUIZ')),
    CONSTRAINT "AiJob_status_check" CHECK ("status" IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
    CONSTRAINT "AiJob_attempt_check" CHECK ("attempt" > 0)
);

CREATE INDEX "AiJob_entityId_idx" ON "AiJob"("entityId");
-- Finds a user's unfinished jobs of one kind when sweeping stale ones.
CREATE INDEX "AiJob_open_idx" ON "AiJob"("userId", "kind", "createdAt")
    WHERE "status" IN ('PENDING', 'RUNNING');
CREATE INDEX "AiJob_createdAt_idx" ON "AiJob"("createdAt");

ALTER TABLE "AiJob" ADD CONSTRAINT "AiJob_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AiCall" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "jobId" UUID NOT NULL,
    -- What the call was for, such as "passage.content" or "artifact.question".
    "feature" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "latencyMs" INTEGER NOT NULL,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiCall_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AiCall_status_check" CHECK ("status" IN ('OK', 'ERROR', 'TIMEOUT'))
);

CREATE INDEX "AiCall_jobId_idx" ON "AiCall"("jobId");
CREATE INDEX "AiCall_feature_createdAt_idx" ON "AiCall"("feature", "createdAt");

ALTER TABLE "AiCall" ADD CONSTRAINT "AiCall_jobId_fkey"
    FOREIGN KEY ("jobId") REFERENCES "AiJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
