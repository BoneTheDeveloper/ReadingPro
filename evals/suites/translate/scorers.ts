// The criteria for a word lookup: code compares it with the accepted answers.
import { checked, type Scorer } from "../../lib/scorer";
import type { TranslateCase } from "./cases/schema";

type TranslateScorer = Scorer<TranslateCase, { translation: string; lemma: string; partOfSpeech: string }>;

// Vietnamese accents carry meaning, so they are kept.
const normal = (text: string) => text.normalize("NFC").toLowerCase().trim();

const meaningAccuracy: TranslateScorer = {
  name: "meaning_accuracy",
  by: "code",
  score: ({ expect }, { translation }) =>
    checked(
      expect.translations.some((t) => normal(translation).includes(normal(t)))
        ? []
        : [`"${translation}", expected ${expect.translations.join(" / ")}`],
      translation,
    ),
};

const lemmaAccuracy: TranslateScorer = {
  name: "lemma_accuracy",
  by: "code",
  score: ({ expect }, { lemma }) =>
    checked(normal(lemma) === normal(expect.lemma) ? [] : [`"${lemma}", expected "${expect.lemma}"`], lemma),
};

const posAccuracy: TranslateScorer = {
  name: "pos_accuracy",
  by: "code",
  score: ({ expect }, { partOfSpeech }) =>
    checked(partOfSpeech === expect.partOfSpeech ? [] : [`${partOfSpeech}, expected ${expect.partOfSpeech}`], partOfSpeech),
};

export const scorers: TranslateScorer[] = [meaningAccuracy, lemmaAccuracy, posAccuracy];
