import { log } from "@/server/lib/logger";
import type { Pronunciation } from "@/shared/dictionary/pronunciation-schema";
import { commonsTitles, parseCommonsAudio } from "./commons-audio-parser";
import { parseFreeDictionary } from "./free-dictionary-parser";
import { findPronunciation, savePronunciation, type PronunciationFields } from "./pronunciation-repository";

const DICTIONARY_API = "https://api.dictionaryapi.dev/api/v2/entries/en/";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
// Wikimedia asks automated clients to name themselves.
const USER_AGENT = "ReadingPro/1.0 (pronunciation lookup)";
const TIMEOUT_MS = 3_000;
const DAY_MS = 86_400_000;
/** A found word is checked again after a month, a miss after a day. */
const FOUND_TTL_MS = 30 * DAY_MS;
const MISS_TTL_MS = DAY_MS;

const EMPTY: PronunciationFields = { ukIpa: null, usIpa: null, ukAudioUrl: null, usAudioUrl: null };

const isEmpty = (found: PronunciationFields) =>
  !found.ukIpa && !found.usIpa && !found.ukAudioUrl && !found.usAudioUrl;

/** The parsed answer; null when the source could not be asked. A 404 is an answer: no such word. */
async function ask<T>(source: string, url: string, parse: (body: unknown) => T, term: string): Promise<T | null> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    });
    if (response.status === 404) return parse(null);
    if (!response.ok) throw new Error(`${source} answered ${response.status}`);
    return parse(await response.json());
  } catch (error) {
    log.warn({ err: error, term, source }, "pronunciation lookup failed");
    return null;
  }
}

/** IPA from the Free Dictionary API; recordings from Wikimedia Commons. */
async function fetchFromSources(term: string): Promise<{ found: PronunciationFields; complete: boolean }> {
  const commonsQuery = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    prop: "imageinfo",
    iiprop: "url",
    titles: commonsTitles(term).join("|"),
  });
  const [ipa, audio] = await Promise.all([
    ask("Free Dictionary API", DICTIONARY_API + encodeURIComponent(term), parseFreeDictionary, term),
    ask("Wikimedia Commons", `${COMMONS_API}?${commonsQuery}`, parseCommonsAudio, term),
  ]);
  return { found: { ...EMPTY, ...ipa, ...audio }, complete: !!ipa && !!audio };
}

function toPronunciation(term: string, found: PronunciationFields): Pronunciation {
  return {
    term,
    uk: { ipa: found.ukIpa, audioUrl: found.ukAudioUrl },
    us: { ipa: found.usIpa, audioUrl: found.usAudioUrl },
  };
}

/**
 * UK and US pronunciation of a normalized term, from the cache while it is
 * fresh. When a source cannot be asked, nothing is cached and the answer is
 * the older cache entry or whatever the other source gave, so the client falls
 * back to browser speech; it never fails the request.
 */
export async function getPronunciation(term: string, now = new Date()): Promise<Pronunciation> {
  const cached = await findPronunciation(term);
  if (cached) {
    const ttl = isEmpty(cached) ? MISS_TTL_MS : FOUND_TTL_MS;
    if (now.getTime() - cached.fetchedAt.getTime() < ttl) return toPronunciation(term, cached);
  }
  const { found, complete } = await fetchFromSources(term);
  if (!complete) return toPronunciation(term, cached ?? found);
  await savePronunciation(term, found);
  return toPronunciation(term, found);
}
