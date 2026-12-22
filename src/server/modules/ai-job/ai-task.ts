// One declaration per AI call: its model, prompt, output schema and settings,
// kept beside the feature that uses it. This file is the only one that runs
// them, so limits, tracking and eval overrides work the same for every call.
import { generateText, Output, streamText, type LanguageModel, type ModelMessage } from "ai";
import type { ZodType } from "zod";
import { startAiCall } from "./ai-job-service";

type AiTaskBase<I> = {
  /** Names the call in tracking and evals, such as "quiz.questions". Renaming it splits its history. */
  name: string;
  model: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: (input: I) => number;
  /** The system prompt: the rules. */
  instructions: (input: I) => string;
  /** The data the rules apply to. */
  prompt: (input: I) => string | ModelMessage[];
};

/** Without a schema the model answers in plain text. */
export type TextTask<I> = AiTaskBase<I> & { schema?: undefined };
export type ObjectTask<I, T> = AiTaskBase<I> & { schema: (input: I) => ZodType<T> };
type AiTask<I> = TextTask<I> | ObjectTask<I, unknown>;

/** What an eval may change about a call. The app passes none of it. */
export type AiOverrides = {
  model?: string;
  /** A whole prompt, or a function that edits the one the app built for this input. */
  instructions?: string | ((current: string) => string);
  temperature?: number;
  /** Lets an eval meter the call; `step` is the task's name. */
  wrapModel?: (modelId: string, step: string) => LanguageModel;
};

export type AiCallOptions = {
  /** The job the call belongs to; calls made while a user waits have none. */
  jobId?: string;
  /** Marks an eval's call, which is never recorded. */
  overrides?: AiOverrides;
};

export function defineAiTask<I>(task: TextTask<I>): TextTask<I>;
export function defineAiTask<I, T>(task: ObjectTask<I, T>): ObjectTask<I, T>;
export function defineAiTask(task: unknown) {
  return task;
}

/** The settings a call runs with, after any overrides. */
export function resolveAiTask<I>(task: AiTask<I>, input: I, overrides: AiOverrides = {}) {
  const current = task.instructions(input);
  return {
    model: overrides.model || task.model,
    temperature: overrides.temperature ?? task.temperature,
    instructions:
      typeof overrides.instructions === "function"
        ? overrides.instructions(current)
        : overrides.instructions || current,
  };
}

function buildRequest<I>(task: AiTask<I>, input: I, overrides?: AiOverrides) {
  const { model, temperature, instructions } = resolveAiTask(task, input, overrides);
  return {
    model: overrides?.wrapModel ? overrides.wrapModel(model, task.name) : model,
    temperature,
    instructions,
    prompt: task.prompt(input),
    maxOutputTokens: task.maxOutputTokens,
    abortSignal: task.timeoutMs && AbortSignal.timeout(task.timeoutMs(input)),
  };
}

/** Runs a task and returns its text, or its object checked against the schema. */
export function runAiTask<I>(task: TextTask<I>, input: I, options?: AiCallOptions): Promise<string>;
export function runAiTask<I, T>(task: ObjectTask<I, T>, input: I, options?: AiCallOptions): Promise<T>;
export async function runAiTask<I>(
  task: AiTask<I>,
  input: I,
  { jobId, overrides }: AiCallOptions = {},
): Promise<unknown> {
  const request = buildRequest(task, input, overrides);
  const call = overrides ? null : startAiCall({ jobId, feature: task.name, model: task.model });
  try {
    if (!task.schema) {
      const { text, usage } = await generateText(request);
      await call?.succeed(usage);
      return text;
    }
    const result = await generateText({ ...request, output: Output.object({ schema: task.schema(input) }) });
    // Reading the output throws when the model stopped before finishing it.
    const output = result.output;
    await call?.succeed(result.usage);
    return output;
  } catch (error) {
    await call?.fail(error);
    throw error;
  }
}

/** Streams a text task. The call is recorded when the stream ends or breaks. */
export function streamAiTask<I>(task: TextTask<I>, input: I) {
  const call = startAiCall({ jobId: undefined, feature: task.name, model: task.model });
  return streamText({
    ...buildRequest(task, input),
    onError: ({ error }) => call.fail(error),
    onEnd: ({ usage }) => call.succeed(usage),
  });
}
