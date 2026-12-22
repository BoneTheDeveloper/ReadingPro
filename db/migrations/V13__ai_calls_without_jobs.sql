-- Chat answers and word lookups run while the user waits, so their calls have no
-- job. "release" is the git commit of the deployment that made the call: it
-- pins the prompt, schema and settings the call ran with.
ALTER TABLE "AiCall" ALTER COLUMN "jobId" DROP NOT NULL;
ALTER TABLE "AiCall" ADD COLUMN "release" TEXT;
