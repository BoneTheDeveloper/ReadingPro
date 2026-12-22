// Records the time, tokens and AI Gateway cost of every model call an eval
// makes, per step, so a case shows what its task and its judge cost.
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { gateway, wrapLanguageModel, type LanguageModel } from "ai";
import { wrapAISDKModel } from "evalite/ai-sdk";

export type StepUsage = {
  step: string;
  model: string;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  /** US dollars, as AI Gateway reports it; null when the gateway gave none. */
  costUsd: number | null;
  /** Answered from Evalite's cache: nothing was paid and `ms` means nothing. */
  cached: boolean;
};

const calls = new AsyncLocalStorage<StepUsage[]>();
/** Which repeat of a case is running; 0 for the first. */
const repeat = new AsyncLocalStorage<number>();

/** Gives a repeat its own cache entries, so it is a new sample and not a copy of the first. */
export const asRepeat = <T>(index: number, fn: () => Promise<T>): Promise<T> => repeat.run(index, fn);

/** Set by the layer under the cache, so the layer above knows the gateway ran. */
const gatewayCall = new AsyncLocalStorage<{ reached: boolean }>();

/** Runs `fn` and returns the model calls made inside it. */
export async function withUsage<T>(fn: () => Promise<T>): Promise<{ value: T; usage: StepUsage[] }> {
  const usage: StepUsage[] = [];
  const value = await calls.run(usage, fn);
  return { value, usage };
}

const tokens = (count: unknown) =>
  typeof count === "number" ? count : ((count as { total?: number } | undefined)?.total ?? 0);

/**
 * A gateway model that Evalite traces and caches. Usage is recorded above the
 * cache, which keeps the gateway's original cost, so a cached answer still
 * shows what that call costs.
 * EVAL_NO_CACHE=1 makes every request unique, so each one reaches the model;
 * Evalite's own --noCache flag has no effect on these calls.
 */
export function meteredModel(modelId: string, step: string): LanguageModel {
  const marked = wrapLanguageModel({
    model: gateway(modelId),
    middleware: {
      specificationVersion: "v3",
      wrapGenerate: ({ doGenerate }) => {
        const call = gatewayCall.getStore();
        if (call) call.reached = true;
        return doGenerate();
      },
    },
  });
  return wrapLanguageModel({
    model: wrapAISDKModel(marked) as typeof marked,
    middleware: {
      specificationVersion: "v3",
      transformParams: async ({ params }) => {
        const sample = process.env.EVAL_NO_CACHE ? randomUUID() : repeat.getStore();
        return sample ? { ...params, providerOptions: { ...params.providerOptions, evals: { sample } } } : params;
      },
      wrapGenerate: async ({ doGenerate }) => {
        const call = { reached: false };
        const startedAt = performance.now();
        const result = await gatewayCall.run(call, async () => await doGenerate());
        const cost = (result.providerMetadata?.gateway as { cost?: string } | undefined)?.cost;
        calls.getStore()?.push({
          step,
          model: modelId,
          ms: Math.round(performance.now() - startedAt),
          inputTokens: tokens(result.usage.inputTokens),
          outputTokens: tokens(result.usage.outputTokens),
          costUsd: cost != null ? Number(cost) : null,
          cached: !call.reached,
        });
        return result;
      },
    },
  });
}

export function sumUsage(usage: StepUsage[]) {
  return {
    calls: usage.length,
    inputTokens: usage.reduce((sum, call) => sum + call.inputTokens, 0),
    outputTokens: usage.reduce((sum, call) => sum + call.outputTokens, 0),
    cachedCalls: usage.filter((call) => call.cached).length,
    costUsd: usage.some((call) => call.costUsd === null)
      ? null
      : usage.reduce((sum, call) => sum + (call.costUsd ?? 0), 0),
  };
}

export const formatUsd = (usd: number | null) => (usd === null ? "unknown" : `$${usd.toFixed(5)}`);

/** The cost of some calls as a column shows it. */
export function formatCost(usage: StepUsage[]): string {
  if (usage.length === 0) return "-";
  const { calls: count, cachedCalls, costUsd } = sumUsage(usage);
  return `${formatUsd(costUsd)}${cachedCalls === count ? " (cached)" : cachedCalls ? " (part cached)" : ""}`;
}
