// Reads the IPA out of the Free Dictionary API's answer (https://dictionaryapi.dev).
// Its audio files are no longer served, but their names still tell which accent
// an IPA belongs to: ".../schedule-uk.mp3", ".../schedule-us.mp3".

type Phonetic = { text?: unknown; audio?: unknown };

export type DictionaryIpa = { ukIpa: string | null; usIpa: string | null };

const ACCENT_FILE = /-(uk|us)\.mp3$/i;

const cleanIpa = (text: unknown) =>
  typeof text === "string" ? text.trim().replace(/^[/[]+|[/\]]+$/g, "").trim() || null : null;

/**
 * The UK and US IPA. An accent with no IPA of its own takes the first IPA the
 * entry has, which is better than none.
 */
export function parseFreeDictionary(body: unknown): DictionaryIpa {
  const phonetics: Phonetic[] = (Array.isArray(body) ? body : [])
    .flatMap((entry) => (Array.isArray(entry?.phonetics) ? entry.phonetics : []))
    .filter((phonetic): phonetic is Phonetic => typeof phonetic === "object" && phonetic !== null);

  const found: Record<"uk" | "us", string | null> = { uk: null, us: null };
  for (const phonetic of phonetics) {
    const audio = typeof phonetic.audio === "string" ? phonetic.audio.trim() : "";
    const accent = audio.match(ACCENT_FILE)?.[1]?.toLowerCase() as "uk" | "us" | undefined;
    if (accent && !found[accent]) found[accent] = cleanIpa(phonetic.text);
  }

  const anyIpa = phonetics.map((phonetic) => cleanIpa(phonetic.text)).find(Boolean) ?? null;
  return { ukIpa: found.uk ?? anyIpa, usIpa: found.us ?? anyIpa };
}
