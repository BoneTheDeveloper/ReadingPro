// What an eval may change about a model call. The app passes none of it, so
// every call runs with its own model and prompt.
import type { LanguageModel } from "ai";

export type AiOverrides = {
  model?: string;
  instructions?: string;
  temperature?: number;
  /** Lets an eval meter the call; `step` names it. */
  wrapModel?: (modelId: string, step: string) => LanguageModel;
};

export const resolveModel = (modelId: string, step: string, overrides: AiOverrides = {}): LanguageModel =>
  overrides.wrapModel ? overrides.wrapModel(modelId, step) : modelId;
