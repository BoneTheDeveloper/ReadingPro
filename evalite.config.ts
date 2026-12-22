import { fileURLToPath } from "node:url";
import { defineConfig } from "evalite/config";
import { createSqliteStorage } from "evalite/sqlite-storage";

// Evals call real models through the AI Gateway, so they cost money and run
// only on demand. Evalite loads .env itself; .env.local is added in setup.
export default defineConfig({
  // Keeps every run, so the UI can compare a run with earlier ones.
  storage: () => createSqliteStorage("./evals/.evalite.db"),
  viteConfig: {
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  },
  setupFiles: ["./evals/lib/setup.ts"],
  // One generation plus one judge call; the passage model alone may take up to 170 s.
  testTimeout: 400_000,
  maxConcurrency: 10,
  // EVAL_TRIALS=3 samples every case three times, to compare two setups.
  trialCount: Number(process.env.EVAL_TRIALS) || 1,
});
