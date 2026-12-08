import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Evals call the real models through the AI Gateway, so they cost money and
// run only on demand (`pnpm eval`), never in `pnpm test`. They need no
// database: generation is called without a job, so nothing is recorded.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["evals/**/*.eval.ts"],
    // One generation plus one judge call; the passage model alone may take up to 170 s.
    testTimeout: 400_000,
    maxConcurrency: 4,
    env: { LOG_LEVEL: "warn" },
  },
});
