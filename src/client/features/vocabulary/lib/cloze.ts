import { findTerm } from "@/shared/vocabulary/term-match";

type SentencePart = { text: string; isTerm: boolean };

/**
 * The sentence cut around every occurrence of the term, so the front can blank
 * them and the back can bold them. Null when the sentence does not contain it.
 */
export function splitByTerm(sentence: string, term: string): SentencePart[] | null {
  const parts: SentencePart[] = [];
  let rest = sentence;
  let match = findTerm(rest, term);
  while (match) {
    if (match.start > 0) parts.push({ text: rest.slice(0, match.start), isTerm: false });
    parts.push({ text: rest.slice(match.start, match.end), isTerm: true });
    rest = rest.slice(match.end);
    match = findTerm(rest, term);
  }
  if (parts.length === 0) return null;
  if (rest) parts.push({ text: rest, isTerm: false });
  return parts;
}
