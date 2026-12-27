// Loads hand-written eval cases: one JSON file per case, named after its `id`.
// Source texts and words are original or synthetic; no user data.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const caseId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "kebab-case id");

/** A passage several cases share: the name of a file in evals/fixtures/passages/. */
export const sharedPassage = z
  .string()
  .transform((name) => readFileSync(new URL(`../fixtures/passages/${name}.txt`, import.meta.url), "utf8").trim());

/** Reads and validates every case in `dir`; any invalid file fails the whole load. */
export function loadCases<T extends z.ZodType<{ id: string }>>(dir: URL, schema: T): z.infer<T>[] {
  const path = fileURLToPath(dir);
  const files = readdirSync(path).filter((file) => file.endsWith(".json")).sort();
  return files.map((file) => {
    const parsed = schema.safeParse(JSON.parse(readFileSync(join(path, file), "utf8")));
    if (!parsed.success) throw new Error(`${file}: ${z.prettifyError(parsed.error)}`);
    if (parsed.data.id !== basename(file, ".json")) {
      throw new Error(`${file}: id "${parsed.data.id}" must match the file name`);
    }
    return parsed.data;
  });
}
