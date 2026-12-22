/**
 * Step functions for artifact generation.
 */
import { generateAndStoreArtifact } from "../artifact-generator";
import { updateArtifactStatus } from "../artifact-repository";
import { AppError } from "@/server/lib/errors";
import { completeAiJob, failAiJob, runAiJobStep } from "@/server/modules/ai-job";
import type { StudioArtifactType } from "@/shared/enums";

export interface ArtifactGenerationInput {
  artifactId: string;
  userId: string;
  passageId: string;
  type: StudioArtifactType;
  /** Generation options for the type; absent on runs started before options existed. */
  options?: unknown;
  /** Absent on runs started before AI jobs existed. */
  jobId?: string;
}

export async function generateArtifactStep(args: ArtifactGenerationInput) {
  "use step";
  await runAiJobStep(args.jobId, async () => {
    await generateAndStoreArtifact({
      artifactId: args.artifactId,
      userId: args.userId,
      passageId: args.passageId,
      type: args.type,
      options: args.options,
      jobId: args.jobId,
    });
    await completeAiJob(args.jobId);
  });
}

export async function failStep(args: ArtifactGenerationInput) {
  "use step";
  const artifact = await updateArtifactStatus({
    id: args.artifactId,
    userId: args.userId,
    status: "FAILED",
  });
  await failAiJob(args.jobId);
  if (!artifact) {
    throw new AppError("artifact.not_found", "Artifact not found", { id: args.artifactId });
  }
}
