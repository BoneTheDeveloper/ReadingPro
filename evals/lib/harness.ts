// Grades through Claude Code on this machine instead of AI Gateway. It uses the
// signed-in Claude account, so the gateway is not charged for it.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { z } from "zod";

/** Pinned, so scores do not move when the `sonnet` alias does. */
export const HARNESS_MODEL = "claude-sonnet-5-6";
const MAX_PROCESSES = 5;
const TIMEOUT_MS = 180_000;
/** Answers are kept, so grading the same output again uses none of the plan's limits. */
const CACHE = fileURLToPath(new URL("../.harness-cache/", import.meta.url));

let running = 0;
const waiting: (() => void)[] = [];
async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PROCESSES) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await fn();
  } finally {
    const next = waiting.shift();
    // A waiting call takes over this slot, so the count stays the same.
    if (next) next();
    else running--;
  }
}

function runClaude(args: string[], input: string): Promise<string> {
  // An API key here would bill the API, and the parent session's settings would leak in.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ANTHROPIC|CLAUDE)/.test(key)));
  return new Promise((resolve, reject) => {
    // Outside the repository, so no CLAUDE.md reaches the grader.
    const child = spawn("claude", args, { cwd: tmpdir(), env: env as NodeJS.ProcessEnv, timeout: TIMEOUT_MS });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(`claude exited with ${code}: ${(stderr || stdout).slice(0, 500)}`)),
    );
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

function readCache(file: string): unknown {
  if (process.env.EVAL_NO_CACHE) return undefined;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

/**
 * One grading session without tools, settings or memory; the answer follows
 * `schema`. Another `grader` number is another independent session.
 */
export async function askHarness<T extends z.ZodType>(
  schema: T,
  instructions: string,
  prompt: string,
  grader = 0,
): Promise<z.infer<T>> {
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema);
  const key = JSON.stringify([HARNESS_MODEL, instructions, prompt, jsonSchema, grader]);
  const file = `${CACHE}${createHash("sha256").update(key).digest("hex")}.json`;
  const cached = schema.safeParse(readCache(file));
  if (cached.success) return cached.data;
  const stdout = await withSlot(() =>
    runClaude(
      [
        "--print",
        ...["--model", HARNESS_MODEL],
        ...["--system-prompt", instructions],
        ...["--json-schema", JSON.stringify(jsonSchema)],
        ...["--output-format", "json"],
        ...["--tools", ""],
        ...["--setting-sources", ""],
        "--strict-mcp-config",
        "--no-session-persistence",
      ],
      prompt,
    ),
  );
  const result = JSON.parse(stdout) as { is_error: boolean; result?: string; structured_output?: unknown };
  if (result.is_error) throw new Error(`claude could not grade: ${result.result}`);
  const answer = schema.parse(result.structured_output);
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, JSON.stringify(result.structured_output));
  return answer;
}
