import { z } from "zod";
import { shuffle } from "@/server/lib/shuffle";
import { defineAiTask } from "@/server/modules/ai-job";
import {
  QuestionFormat,
  type Difficulty,
  type FlashcardGenerationOptions,
  type QuestionGenerationOptions,
} from "@/shared/studio/generation-options";

/**
 * The AI calls behind Studio artifacts. Each generation option maps to one
 * explicit instruction, so a change in the UI is a change in one line here.
 */

// ─── Shared by both calls ──────────────────────────────────────────

const MODEL = "openai/gpt-6-luna";
const PASSAGE_CHAR_LIMIT = 10_000;

export type ArtifactInput<O> = { passage: string; options: O };

/** Larger sets take longer to write; give each item its own share of time. */
const timeoutFor = (count: number) => 30_000 + count * 6_000;

const lines = (...parts: string[]) => parts.join("\n");
const section = (tag: string, ...body: string[]) => `<${tag}>\n${lines(...body)}\n</${tag}>`;

const EXAMPLE_PASSAGE =
  "The town library used to close at six. Last year it began opening until ten on weekdays, and a grant paid for two extra staff. Visits by students doubled, but visits by older readers stayed the same. The grant ends in June, and the council has not said whether it will pay the staff after that.";

// ─── Questions ─────────────────────────────────────────────────────

const TRUE_FALSE_NOT_GIVEN_OPTIONS = ["True", "False", "Not Given"] as const;

const DIFFICULTY: Record<Difficulty, string> = {
  EASY: "EASY: the answer is stated in one sentence, and the question stays close to its wording. Ask about key details and the meaning of words in context.",
  MEDIUM:
    "MEDIUM: the answer is stated in the passage, but the question and correct option express it in different words. Do not reuse the passage's own phrasing; names, numbers and key terms may stay. Ask about details, the main idea and the meaning of words in context.",
  HARD: "HARD: the reader must combine two or more sentences, or work out something the passage supports but does not state. Ask about the main idea, links between ideas and inferences.",
};

const FORMAT: Record<QuestionFormat, string> = {
  MULTIPLE_CHOICE: "- MULTIPLE_CHOICE: a question with exactly 4 options.",
  TRUE_FALSE_NOT_GIVEN:
    '- TRUE_FALSE_NOT_GIVEN: a statement with the options "True", "False", "Not Given". True: the passage supports it. False: the passage contradicts it. Not Given: the passage neither supports nor contradicts it. Vary the answers across the set.',
  FILL_BLANK:
    "- FILL_BLANK: a new sentence restating a key point of the passage, with one meaningful word or short phrase replaced by ____. Give exactly 4 options of the same part of speech.",
};

const CHOICE_EXAMPLE: Record<Difficulty, string> = {
  EASY: `MULTIPLE_CHOICE
What did the grant pay for?
- Two more staff members (correct)
- New books for students
- Repairs to the building
- Longer weekend hours`,
  MEDIUM: `MULTIPLE_CHOICE
How did the longer hours affect student visits?
- They became twice as common. (correct)
- They stayed about the same.
- They rose only a little.
- They fell slightly.`,
  HARD: `MULTIPLE_CHOICE
What suggests that the late opening may not last?
- Pay for the extra staff is uncertain after June. (correct)
- The council has refused to pay the extra staff.
- Fewer students are using the library at night.
- Older readers have asked for shorter hours.`,
};

const exampleFor = (format: QuestionFormat, difficulty: Difficulty) =>
  ({
    MULTIPLE_CHOICE: CHOICE_EXAMPLE[difficulty],
    TRUE_FALSE_NOT_GIVEN: `TRUE_FALSE_NOT_GIVEN
Older readers visited more often after the hours changed. (False)
Most students come to the library to prepare for exams. (Not Given)`,
    FILL_BLANK: `FILL_BLANK
After the library changed its hours, visits by older readers were ____.
- unchanged (correct)
- higher
- lower
- unrecorded`,
  })[format];

// Every field is required: structured-output models handle optional fields poorly.
const questionShape = z.object({
  format: z.enum(QuestionFormat),
  text: z.string().describe("The question, the statement, or a sentence containing exactly one ____ gap."),
  options: z.array(z.string()),
  correctIndex: z.number().int().describe("0-based index of the correct option."),
  sourceText: z.string().describe("The passage sentence that best supports the answer; empty for Not Given."),
  explanation: z.string(),
});

/**
 * The schema for one request. A prompt line alone does not hold the model to the
 * chosen formats or the count, and questions in another format are dropped.
 */
export function questionOutputSchemaFor(options: QuestionGenerationOptions) {
  const question = questionShape.extend({ format: z.enum(options.formats) });
  return z.object({ questions: z.array(question).length(options.count) });
}

export const questionsTask = defineAiTask({
  name: "artifact.question",
  model: MODEL,
  timeoutMs: ({ options }: ArtifactInput<QuestionGenerationOptions>) => timeoutFor(options.count),
  schema: ({ options }) => questionOutputSchemaFor(options),
  instructions: ({ options }) =>
    [
      section("role", "You are an English reading teacher writing comprehension questions for language learners."),
      section(
        "rules",
        "- Answering must require the passage. Someone who has not read it should not be able to pick the answer.",
        "- Ask about points that matter to the passage, not incidental details.",
        "- Exactly one option is correct. Every wrong option should tempt a reader who misread the passage, but the passage must rule it out.",
        "- Keep the options of a question similar in length, detail and grammar.",
        "- Do not repeat a question or let one question give away another's answer.",
        "- Keep the language no harder than the passage.",
      ),
      section("difficulty", DIFFICULTY[options.difficulty]),
      section("formats", "Spread the questions evenly across these formats:", ...options.formats.map((f) => FORMAT[f])),
      section(
        "source_text",
        "Copy the one passage sentence that best supports the answer, exactly as written. For Not Given, return an empty string.",
      ),
      section(
        "explanation",
        `Write in ${options.explanationLanguage === "VI" ? "Vietnamese" : "English"}, 1-2 sentences. Say why the answer is right and why the most tempting wrong option is wrong. Refer to options by their content, never by letter or position.`,
      ),
      section(
        "examples",
        "These show the expected quality. Never reuse their content.",
        "",
        `Example passage: ${EXAMPLE_PASSAGE}`,
        ...options.formats.map((f) => `\n${exampleFor(f, options.difficulty)}`),
      ),
    ].join("\n\n"),
  prompt: ({ passage, options }) =>
    `<passage>\n${passage.slice(0, PASSAGE_CHAR_LIMIT)}\n</passage>\n\nBased on the passage above, write exactly ${options.count} questions.`,
});

/**
 * Repairs what the model commonly gets wrong, trims to the requested count and
 * shuffles the options: the model nearly always writes the correct one first.
 */
export function normalizeQuestions(
  output: { questions: z.infer<typeof questionShape>[] },
  options: QuestionGenerationOptions,
  random = Math.random,
) {
  return output.questions
    .filter((q) => options.formats.includes(q.format))
    .map((q) =>
      q.format === QuestionFormat.TRUE_FALSE_NOT_GIVEN ? { ...q, options: [...TRUE_FALSE_NOT_GIVEN_OPTIONS] } : q,
    )
    .filter((q) => q.options.length >= 2 && q.options.length <= 4 && q.correctIndex >= 0 && q.correctIndex < q.options.length)
    .slice(0, options.count)
    .map((q) => {
      if (q.format === QuestionFormat.TRUE_FALSE_NOT_GIVEN) return q;
      const order = shuffle(q.options.map((_, index) => index), random);
      return { ...q, options: order.map((index) => q.options[index]!), correctIndex: order.indexOf(q.correctIndex) };
    });
}

// ─── Flashcards ────────────────────────────────────────────────────

const flashcardOutputSchema = z.object({
  cards: z.array(z.object({ front: z.string(), back: z.string(), example: z.string() })),
});

/** Cards about the passage's ideas; the others teach its words and carry an example. */
const isIdeaDeck = (options: FlashcardGenerationOptions) => options.contentType === "CONCEPT";

export const flashcardsTask = defineAiTask({
  name: "artifact.flashcard",
  model: MODEL,
  timeoutMs: ({ options }: ArtifactInput<FlashcardGenerationOptions>) => timeoutFor(options.count),
  schema: () => flashcardOutputSchema,
  instructions: ({ options }) => {
    const ideas = isIdeaDeck(options);
    return [
      section("role", "You are an English teacher making flashcards from a passage for language learners."),
      section(
        "rules",
        "- Each card tests one thing. No lists.",
        "- Every card is distinct.",
        "- Skip names and details that matter only in this passage.",
      ),
      ideas
        ? section(
            "content",
            "The most important ideas in the passage.",
            "front: one short question in English.",
            "back: one short answer supported by the passage.",
            "example: an empty string.",
          )
        : section(
            "content",
            "Words and fixed expressions from the passage that are useful in other texts. Skip very basic words.",
            'front: the base form, without placeholders such as "someone". Most fronts should be single words. Use a phrase only when a dictionary would list it as a collocation, phrasal verb or idiom, never a piece cut from a sentence. "stay the same" is a fixed expression; "opening until ten on weekdays" is not.',
            "back: only the meaning used in this passage, matching its part of speech.",
            "example: the passage sentence that contains the item, copied exactly.",
          ),
      section(
        "back_language",
        options.back === "VI_MEANING"
          ? "Write the back in Vietnamese, at most 12 words."
          : "Write the back in simple English, at most 20 words.",
      ),
      section(
        "examples",
        "These show which fronts and examples to choose. Never reuse their content.",
        "",
        `Example passage: ${EXAMPLE_PASSAGE}`,
        "",
        ideas
          ? "front: Why might the library lose its extra staff after June?"
          : lines(
              "front: grant",
              "example: Last year it began opening until ten on weekdays, and a grant paid for two extra staff.",
              "",
              "front: stay the same",
              "example: Visits by students doubled, but visits by older readers stayed the same.",
            ),
      ),
    ].join("\n\n");
  },
  prompt: ({ passage, options }) =>
    `<passage>\n${passage.slice(0, PASSAGE_CHAR_LIMIT)}\n</passage>\n\nBased on the passage above, make exactly ${options.count} flashcards.`,
});

export function normalizeFlashcards(
  output: z.infer<typeof flashcardOutputSchema>,
  options: FlashcardGenerationOptions,
) {
  const seen = new Set<string>();
  return output.cards
    .filter((c) => {
      const key = c.front.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((c) => ({ front: c.front, back: c.back, example: isIdeaDeck(options) ? null : c.example.trim() || null }))
    .slice(0, options.count);
}
