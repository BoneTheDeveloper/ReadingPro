/**
 * Passage processing workflow.
 * Loads and cleans the source, then rewrites it with AI, with durable execution.
 */
import { preprocessStep, aiProcessStep, failStep, type PassageProcessingInput } from "./steps";

export async function passageProcessingWorkflow(args: PassageProcessingInput) {
  "use workflow";

  try {
    // Step 1: Preprocess (fetch a video's captions, clean and normalize)
    const { normalized } = await preprocessStep(args);
    if (normalized === null) return;

    // Step 2: Run AI processing (metadata + content)
    await aiProcessStep({ ...args, normalized });
  } catch (err) {
    // Fatal failure - mark passage as failed
    await failStep(args);
    throw err;
  }
}
