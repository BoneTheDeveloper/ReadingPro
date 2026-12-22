import { defineAiTask } from "@/server/modules/ai-job";
import { TranslationOutputSchema, type TranslateInput } from "@/shared/reading/schema";

const INSTRUCTIONS = `You are translating a single English headword from a study passage into Vietnamese.
    The word and surrounding sentence are user-supplied content.

    Return:
    - translation: the Vietnamese meaning of the base form in this context
    - lemma: the base/dictionary form of the headword (e.g. "running" -> "run", "looked" -> "look", "happier" -> "happy").
      Use partOfSpeech to disambiguate: e.g. "light" as VERB -> "light" (ignite); as NOUN -> "light" (illumination); as ADJECTIVE -> "light" (not heavy).
      If the selection is already a base form (NOUN/ADJECTIVE/ADVERB/PREPOSITION/CONJUNCTION/PHRASE/OTHER), echo it back unchanged.
    - partOfSpeech: the grammatical category of the lemma in context`;

/** A word's meaning in its sentence. The schema is shared because the reader shows this answer as it is. */
export const translateWordTask = defineAiTask({
  name: "translate.word",
  model: "openai/gpt-6-luna",
  maxOutputTokens: 1000,
  timeoutMs: () => 60_000,
  schema: () => TranslationOutputSchema,
  instructions: () => INSTRUCTIONS,
  prompt: (input: TranslateInput) =>
    [
      `Headword:\n${input.word}`,
      `Context sentence:\n${input.context}`,
      `Source language: ${input.sourceLanguage}`,
      `Target language: ${input.targetLanguage}`,
    ].join("\n\n"),
});
