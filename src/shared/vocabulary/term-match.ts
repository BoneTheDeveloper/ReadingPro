// Finds a saved word inside a sentence, allowing the common English endings, so
// "delay" is found in "delayed" and "look after" in "looks after".

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The word and its regular -s, -ed and -ing spellings; irregular forms are not
 * covered. Each ending is added only where English spells it that way, so "car"
 * does not match "card", nor "an" "and".
 */
function wordForms(word: string): string[] {
  const forms = [word];
  const sibilant = /(?:[sxzo]|ch|sh)$/i.test(word);
  forms.push(sibilant ? `${word}es` : `${word}s`);
  // One- and two-letter words ("an", "us", "go") take no -ed or -ing but "going".
  if (word.length <= 2) {
    if (/o$/i.test(word)) forms.push(`${word}ing`);
  } else if (/e$/i.test(word)) {
    forms.push(`${word}d`, `${word}ing`, `${word.slice(0, -1)}ing`); // make → making, see → seeing
  } else if (/^[^aeiou]*[aeiou][^aeiouwxy]$/i.test(word)) {
    forms.push(`${word}${word.at(-1)}ed`, `${word}${word.at(-1)}ing`); // stop → stopped, never "stoped"
  } else {
    forms.push(`${word}ed`, `${word}ing`);
    // Longer words may or may not double: visit → visited, begin → beginning.
    if (/[^aeiou][aeiou][^aeiouwxy]$/i.test(word)) forms.push(`${word}${word.at(-1)}ed`, `${word}${word.at(-1)}ing`);
  }
  if (/[^aeiou]y$/i.test(word)) forms.push(`${word.slice(0, -1)}ies`, `${word.slice(0, -1)}ied`); // study → studies
  if (/ie$/i.test(word)) forms.push(`${word.slice(0, -2)}ying`); // lie → lying
  // Longest first, so the whole inflected word is taken.
  return forms.sort((a, b) => b.length - a.length);
}

/** Where the first whole-word occurrence of `term` is in `sentence`, or null. */
export function findTerm(sentence: string, term: string): { start: number; end: number } | null {
  const words = term.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = words.map((word) => `(?:${wordForms(word).map(escapeRegExp).join("|")})`).join("\\s+");
  const match = new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "iu").exec(sentence);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}
