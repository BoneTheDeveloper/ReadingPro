// One hand-written passage eval case per JSON file in evals/passage/cases/.
//
// Conventions for case authors:
// - Source texts are original and synthetic. People, companies and places are
//   fictional, so any detail in the output that is not in the source was made up.
// - `expect.mustKeep` and `expect.mustNotContain` match case- and
//   accent-insensitively. A mustKeep item may list accepted spellings
//   separated by "|", such as "27%|27 percent".
// - `expect.length` overrides the default length window: targetWords +/-15%,
//   with the floor lowered for a source shorter than the target, because the
//   prompt forbids padding.
// - The file name must equal the case `id`.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { z } from "zod";
import { passageGenerationOptionsSchema } from "@/shared/passage/schema";

const cefrLevel = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);

export const passageCaseSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "kebab-case id"),
  note: z.string().min(1),
  // A YOUTUBE case carries its transcript as text: evals never fetch from YouTube.
  sourceType: z.enum(["TEXT", "PDF", "YOUTUBE"]),
  title: z.string(),
  text: z.string().min(1),
  options: passageGenerationOptionsSchema,
  expect: z.object({
    mustKeep: z.array(z.string().min(1)),
    mustNotContain: z.array(z.string().min(1)),
    length: z.object({ min: z.number().int().positive(), max: z.number().int().positive() }).optional(),
    allowedCefr: z.array(cefrLevel).optional(),
    judge: z.string().min(1),
  }),
});

export type PassageCase = z.infer<typeof passageCaseSchema>;

/** Reads and validates every case in `dir`; any invalid file fails the whole load. */
export function loadPassageCases(dir: string): PassageCase[] {
  const files = readdirSync(dir).filter((file) => file.endsWith(".json")).sort();
  return files.map((file) => {
    const parsed = passageCaseSchema.safeParse(JSON.parse(readFileSync(join(dir, file), "utf8")));
    if (!parsed.success) throw new Error(`${file}: ${z.prettifyError(parsed.error)}`);
    if (parsed.data.id !== basename(file, ".json")) {
      throw new Error(`${file}: id "${parsed.data.id}" must match the file name`);
    }
    return parsed.data;
  });
}
