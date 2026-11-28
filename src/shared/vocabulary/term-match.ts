// Finds a saved word inside a sentence, allowing the common English endings, so
// "delay" is found in "delayed" and "look after" in "looks after".

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The word and its regular -s, -ed and -ing spellings; irregular forms are not covered. */
function wordForms(word: string): string[] {
  const forms = [word, `${word}s`, `${word}es`, `${word}ed`, `${word}d`, `${word}ing`];
  if (/e$/i.test(word)) forms.push(`${word.slice(0, -1)}ing`); // make → making
  if (/[^aeiou]y$/i.test(word)) forms.push(`${word.slice(0, -1)}ies`, `${word.slice(0, -1)}ied`); // study → studies
  if (/ie$/i.test(word)) forms.push(`${word.slice(0, -2)}ying`); // lie → lying
  // stop → stopped, run → running
  if (/[^aeiou][aeiou][^aeiouwxy]$/i.test(word)) forms.push(`${word}${word.at(-1)}ed`, `${word}${word.at(-1)}ing`);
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
