import { randomUUID } from "node:crypto";
import { generateText, streamText, type LanguageModel } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { pool } from "@/server/lib/db";
import { defineAiTask, resolveAiTask, runAiTask, streamAiTask } from "./ai-task";

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  generateText: vi.fn(),
  streamText: vi.fn(),
}));

const generate = vi.mocked(generateText);
const names: string[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  generate.mockReset();
  await pool.query(`DELETE FROM "AiCall" WHERE "feature" = ANY($1)`, [names.splice(0)]);
});

function newName() {
  const name = `test.${randomUUID()}`;
  names.push(name);
  return name;
}

const settings = {
  model: "test/model",
  temperature: 0.3,
  timeoutMs: () => 1000,
  instructions: (word: string) => `Explain ${word}.`,
  prompt: (word: string) => word,
};

const calls = async (feature: string) =>
  (await pool.query(`SELECT * FROM "AiCall" WHERE "feature" = $1`, [feature])).rows;

describe("resolveAiTask", () => {
  const task = defineAiTask({ name: "test", ...settings });

  it("keeps the task's settings when nothing is overridden", () => {
    expect(resolveAiTask(task, "run")).toEqual({
      model: "test/model",
      temperature: 0.3,
      instructions: "Explain run.",
    });
  });

  it("replaces the model and temperature, and replaces or edits the instructions", () => {
    expect(resolveAiTask(task, "run", { model: "other/model", temperature: 0, instructions: "New." })).toEqual({
      model: "other/model",
      temperature: 0,
      instructions: "New.",
    });
    const edited = resolveAiTask(task, "run", { instructions: (current) => `${current} Be brief.` });
    expect(edited.instructions).toBe("Explain run. Be brief.");
  });
});

describe("runAiTask", () => {
  it("records a call that has no job, with the release that made it", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abc123");
    generate.mockResolvedValue({ text: "To move fast.", usage: { inputTokens: 5, outputTokens: 4 } } as never);
    const name = newName();

    expect(await runAiTask(defineAiTask({ name, ...settings }), "run")).toBe("To move fast.");
    expect(await calls(name)).toMatchObject([
      { jobId: null, status: "OK", model: "test/model", inputTokens: 5, outputTokens: 4, release: "abc123" },
    ]);
  });

  it("returns a schema task's object", async () => {
    generate.mockResolvedValue({ output: { meaning: "chạy" }, usage: {} } as never);
    const task = defineAiTask({ name: newName(), ...settings, schema: () => z.object({ meaning: z.string() }) });
    const output: { meaning: string } = await runAiTask(task, "run");
    expect(output).toEqual({ meaning: "chạy" });
  });

  it("records the reason a call failed and passes the error on", async () => {
    generate.mockRejectedValue(new DOMException("too slow", "TimeoutError"));
    const name = newName();
    await expect(runAiTask(defineAiTask({ name, ...settings }), "run")).rejects.toThrow("too slow");
    expect(await calls(name)).toMatchObject([{ status: "TIMEOUT", errorCode: "ai.timeout" }]);
  });

  it("runs an eval's call with its overrides and never records it", async () => {
    generate.mockResolvedValue({ text: "ok", usage: {} } as never);
    const wrapped = {} as LanguageModel;
    const wrapModel = vi.fn(() => wrapped);
    const name = newName();

    await runAiTask(defineAiTask({ name, ...settings }), "run", {
      overrides: { model: "other/model", instructions: (current) => `${current} Be brief.`, wrapModel },
    });

    expect(wrapModel).toHaveBeenCalledWith("other/model", name);
    expect(generate.mock.calls[0]![0]).toMatchObject({ instructions: "Explain run. Be brief.", prompt: "run" });
    expect(generate.mock.calls[0]![0].model).toBe(wrapped);
    expect(await calls(name)).toEqual([]);
  });
});

describe("streamAiTask", () => {
  /** Starts a stream and returns the callbacks the SDK would call. */
  function start(name: string) {
    vi.mocked(streamText).mockReset();
    streamAiTask(defineAiTask({ name, ...settings }), "run");
    return vi.mocked(streamText).mock.calls[0]![0] as unknown as {
      onEnd: (event: unknown) => Promise<void>;
      onError: (event: unknown) => Promise<void>;
    };
  }

  it("records a finished stream", async () => {
    const name = newName();
    await start(name).onEnd({ usage: { inputTokens: 5, outputTokens: 4 } });
    expect(await calls(name)).toMatchObject([{ jobId: null, status: "OK", inputTokens: 5, outputTokens: 4 }]);
  });

  it("records a broken stream", async () => {
    const name = newName();
    await start(name).onError({ error: new Error("stream broke") });
    expect(await calls(name)).toMatchObject([{ status: "ERROR", errorCode: "internal" }]);
  });
});
