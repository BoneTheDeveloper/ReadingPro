// Local eval page: `pnpm eval:ui`. Serves the React page in ./ and a small API
// that lists cases and runs, starts a run and streams its results (SSE).
// Binds to 127.0.0.1 only; it is never part of the app or a deploy. Model
// calls go through the AI Gateway with the key from .env.local / .env.
import { readdirSync, readFileSync } from "node:fs";
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { config } from "dotenv";
import { createServer as createViteServer } from "vite";
import { RunManager } from "./run-manager.ts";

config({ path: [".env.local", ".env"], quiet: true });
process.env.LOG_LEVEL ??= "warn";

const PORT = 4317;
const HOST = "127.0.0.1";
const root = fileURLToPath(new URL(".", import.meta.url));
const src = fileURLToPath(new URL("../../src", import.meta.url));

const vite = await createViteServer({
  configFile: false,
  root,
  appType: "spa",
  plugins: [tailwindcss()],
  resolve: { alias: { "@": src } },
  server: { middlewareMode: true },
  logLevel: "warn",
});

// Eval code imports app source through the "@/" alias, so it loads through Vite.
type Runner = typeof import("../lib/passage-runner.ts");
type Cases = typeof import("../lib/passage-case.ts");
type Generate = typeof import("../../src/server/modules/passage/ingestion/generate.ts");
const load = <T>(file: string) => vite.ssrLoadModule(fileURLToPath(new URL(file, import.meta.url))) as Promise<T>;
const runner = await load<Runner>("../lib/passage-runner.ts");
const { loadPassageCases } = await load<Cases>("../lib/passage-case.ts");
const { buildPassageInstructions, PASSAGE_MODEL } = await load<Generate>(
  "../../src/server/modules/passage/ingestion/generate.ts",
);
const { passageGenerationOptionsSchema } = await vite.ssrLoadModule(`${src}/shared/passage/schema.ts`);

const manager = new RunManager();

function readRuns(): unknown[] {
  let files: string[];
  try {
    files = readdirSync(runner.RESULTS_DIR).filter((file) => /^passage-.*\.json$/.test(file)).sort().reverse();
  } catch {
    return [];
  }
  return files.flatMap((file) => {
    try {
      return [{ file, ...JSON.parse(readFileSync(`${runner.RESULTS_DIR}${file}`, "utf8")) }];
    } catch {
      return [];
    }
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function handleApi(req: IncomingMessage, res: ServerResponse, path: string) {
  if (req.method === "GET" && path === "/api/data") {
    const cases = loadPassageCases(runner.PASSAGE_CASES_DIR);
    const instructions = Object.fromEntries(
      cases.map((c) => [c.id, buildPassageInstructions(passageGenerationOptionsSchema.parse(c.options))]),
    );
    return sendJson(res, 200, {
      cases,
      runs: readRuns(),
      defaults: { passageModel: PASSAGE_MODEL, instructions },
      busy: manager.busy,
    });
  }

  if (req.method === "POST" && path === "/api/runs") {
    const body = (await readBody(req)) as { caseIds?: unknown; model?: unknown; instructions?: unknown };
    const caseIds = Array.isArray(body.caseIds) ? body.caseIds.filter((id) => typeof id === "string") : [];
    const cases = loadPassageCases(runner.PASSAGE_CASES_DIR).filter((c) => caseIds.includes(c.id));
    if (!cases.length) return sendJson(res, 400, { error: "Select at least one case." });
    const overrides = {
      model: typeof body.model === "string" && body.model.trim() ? body.model.trim() : undefined,
      instructions: typeof body.instructions === "string" && body.instructions.trim() ? body.instructions : undefined,
    };
    const runId = manager.start({
      cases,
      caseId: (c) => c.id,
      runCase: (c) => runner.runPassageCase(c, overrides),
      save: (results) => runner.saveRun(results, overrides),
      concurrency: 4,
    });
    if (!runId) return sendJson(res, 409, { error: "A run is already in progress." });
    return sendJson(res, 202, { runId });
  }

  const events = /^\/api\/runs\/([\w-]+)\/events$/.exec(path);
  if (req.method === "GET" && events) {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
    const unsubscribe = manager.subscribe(
      events[1],
      (event) => res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`),
      () => res.end(),
    );
    if (!unsubscribe) {
      res.write(`event: error\ndata: ${JSON.stringify({ type: "error", message: "Unknown run." })}\n\n`);
      return res.end();
    }
    req.on("close", unsubscribe);
    return;
  }

  sendJson(res, 404, { error: "Not found." });
}

const server = createHttpServer((req, res) => {
  const path = new URL(req.url ?? "/", `http://${HOST}`).pathname;
  if (path.startsWith("/api/")) {
    handleApi(req, res, path).catch((error: unknown) => {
      if (!res.headersSent) sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    });
    return;
  }
  vite.middlewares(req, res);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} is in use. Stop the other eval:ui (lsof -i :${PORT}) and try again.`);
    process.exit(1);
  }
  throw error;
});

server.listen(PORT, HOST, () => console.log(`Eval UI: http://${HOST}:${PORT}`));
