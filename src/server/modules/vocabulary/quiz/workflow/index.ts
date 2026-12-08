/**
 * Quiz generation workflow: writes a saved quiz's questions in the background,
 * so the learner can close the dialog and come back when it is ready.
 */
import { failQuizStep, generateQuizStep, type QuizGenerationInput } from "./steps";

export async function quizGenerationWorkflow(args: QuizGenerationInput) {
  "use workflow";

  try {
    await generateQuizStep(args);
  } catch (err) {
    await failQuizStep(args);
    throw err;
  }
}
