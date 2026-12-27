// Text comparisons the scorers share.
import lemmatizer from "wink-lemmatizer";

/** Lower case without accents, so "Hòa Lâm" matches "Hoa Lam". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

/** The words of a text, without punctuation, case or accents. */
export const wordsOf = (text: string) => fold(text).replace(/[^a-z0-9]+/g, " ").trim().split(" ");

/** Whether `passage` holds the words of `text` in the same order, side by side. */
export const containsWords = (passage: string, text: string) =>
  ` ${wordsOf(passage).join(" ")} `.includes(` ${wordsOf(text).join(" ")} `);

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

const baseForms = (word: string) => [
  word,
  lemmatizer.verb(word),
  lemmatizer.noun(word),
  lemmatizer.adjective(word),
];

/**
 * True when the text uses the term in any form: every word of the term must
 * start some word of the text, give or take its last two letters, or share a
 * base form with one (run, ran).
 */
export function containsForm(text: string, term: string): boolean {
  const split = (value: string) => fold(value).split(/[^a-z0-9]+/).filter(Boolean);
  const words = split(text);
  const textForms = new Set(words.flatMap(baseForms));
  const wanted = split(term);
  return (
    wanted.length > 0 &&
    wanted.every((part) => {
      const stem = part.slice(0, Math.max(3, part.length - 2));
      return words.some((word) => word.startsWith(stem)) || baseForms(part).some((form) => textForms.has(form));
    })
  );
}
