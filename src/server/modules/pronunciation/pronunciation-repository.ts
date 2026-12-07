import { pool, type Queryable } from "@/server/lib/db";
import type { CommonsAudio } from "./commons-audio-parser";
import type { DictionaryIpa } from "./free-dictionary-parser";

export type PronunciationFields = DictionaryIpa & CommonsAudio;

export type PronunciationRow = PronunciationFields & { term: string; fetchedAt: Date };

export async function findPronunciation(term: string, db: Queryable = pool): Promise<PronunciationRow | null> {
  const { rows } = await db.query<PronunciationRow>(
    `SELECT "term", "ukIpa", "usIpa", "ukAudioUrl", "usAudioUrl", "fetchedAt"
     FROM "Pronunciation" WHERE "term" = $1`,
    [term],
  );
  return rows[0] ?? null;
}

export async function savePronunciation(
  term: string,
  found: PronunciationFields,
  db: Queryable = pool,
): Promise<void> {
  await db.query(
    `INSERT INTO "Pronunciation" ("term", "ukIpa", "usIpa", "ukAudioUrl", "usAudioUrl", "fetchedAt")
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT ("term") DO UPDATE
     SET "ukIpa" = $2, "usIpa" = $3, "ukAudioUrl" = $4, "usAudioUrl" = $5, "fetchedAt" = now()`,
    [term, found.ukIpa, found.usIpa, found.ukAudioUrl, found.usAudioUrl],
  );
}
