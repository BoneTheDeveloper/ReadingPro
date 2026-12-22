// Word lookup evals: the app's translate call on the words in ./cases, checked
// against accepted answers. No judge.
//
//   pnpm exec evalite run evals/translate
import { z } from "zod";
import type { AiOverrides } from "@/server/lib/ai-overrides";
import { TRANSLATE_MODEL, translateWord } from "@/server/modules/translate/translate-service";
import { PartOfSpeech } from "@/shared/enums";
import { TranslateInputSchema } from "@/shared/reading/schema";
import { caseId, loadCases } from "../lib/cases";
import { check } from "../lib/scorers";
import { defaultVariant, defineSuite, type Variant } from "../lib/suite";

const schema = z.object({
  id: caseId,
  word: z.string().min(1),
  context: z.string().min(1),
  expect: z.object({
    // The meaning must contain one of these.
    translations: z.array(z.string().min(1)).min(1),
    lemma: z.string().min(1),
    partOfSpeech: z.enum(PartOfSpeech),
  }),
});

// Add variants here to compare models, prompts or temperatures.
const variants: Variant<AiOverrides>[] = [defaultVariant(TRANSLATE_MODEL)];

// Vietnamese accents carry meaning, so they are kept.
const normal = (text: string) => text.normalize("NFC").toLowerCase().trim();

defineSuite({
  name: "word translation",
  cases: loadCases(new URL("./cases/", import.meta.url), schema),
  variants,
  run: (testCase, overrides) =>
    translateWord(TranslateInputSchema.parse({ word: testCase.word, context: testCase.context }), overrides),
  checkNames: ["meaning_accuracy", "lemma_accuracy", "pos_accuracy"],
  check: ({ expect }, output) => [
    check(
      "meaning_accuracy",
      expect.translations.some((t) => normal(output.translation).includes(normal(t)))
        ? []
        : [`"${output.translation}", expected ${expect.translations.join(" / ")}`],
      output.translation,
    ),
    check(
      "lemma_accuracy",
      normal(output.lemma) === normal(expect.lemma) ? [] : [`"${output.lemma}", expected "${expect.lemma}"`],
      output.lemma,
    ),
    check(
      "pos_accuracy",
      output.partOfSpeech === expect.partOfSpeech ? [] : [`${output.partOfSpeech}, expected ${expect.partOfSpeech}`],
      output.partOfSpeech,
    ),
  ],
  columns: (testCase, output) => [
    { label: "Headword", value: testCase.word },
    { label: "Translation", value: output.translation },
  ],
});
