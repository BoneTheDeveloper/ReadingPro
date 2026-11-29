import type { VocabularyImportRow } from "@/shared/vocabulary/import-schema";

type Word = { term: string; translation: string };

const pairKey = (word: Word) => JSON.stringify([word.term, word.translation]);

/**
 * What importing the rows would do. Rows are already normalized, so a pair
 * matches the way the server matches it.
 */
export function previewImport(
  rows: VocabularyImportRow[],
  saved: Word[],
  deckNames: string[],
  duplicates: "skip" | "allow",
) {
  const seen = new Set(saved.map(pairKey));
  const decks = new Map<string, number>();
  let dupes = 0;
  const kept = rows.filter((row) => {
    const key = pairKey(row);
    const repeat = seen.has(key);
    seen.add(key);
    if (repeat) dupes++;
    return duplicates === "allow" || !repeat;
  });
  for (const row of rows) {
    if (row.deckName) decks.set(row.deckName, (decks.get(row.deckName) ?? 0) + 1);
  }
  const existing = new Set(deckNames);
  return {
    decks: [...decks].map(([name, count]) => ({ name, count, exists: existing.has(name) })),
    withoutDeck: rows.filter((row) => !row.deckName).length,
    dupes,
    total: kept.length,
  };
}
