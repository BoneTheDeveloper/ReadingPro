// What an eval may change about a model call. The app passes none of it, so
// every call runs with its own model and prompt.
import type { LanguageModel } from "ai";

export type AiOverrides = {
  model?: string;
  /** A whole prompt, or a function that edits the one the app built for this input. */
  instructions?: string | ((current: string) => string);
  temperature?: number;
  /** Lets an eval meter the call; `step` names it. */
  wrapModel?: (modelId: string, step: string) => LanguageModel;
};

export const resolveInstructions = (current: string, { instructions }: AiOverrides): string =>
  typeof instructions === "function" ? instructions(current) : instructions || current;

export const resolveModel = (modelId: string, step: string, overrides: AiOverrides = {}): LanguageModel =>
  overrides.wrapModel ? overrides.wrapModel(modelId, step) : modelId;
