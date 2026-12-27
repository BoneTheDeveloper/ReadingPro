// The criteria for generated questions, one block each.
import { z } from "zod";
import type { QuestionContent } from "@/shared/studio/artifact";
import type { Difficulty } from "@/shared/studio/generation-options";
import { scoreAnswerKey } from "../../lib/answer-key";
import { item, type Scorer } from "../../lib/scorer";
import { containsWords, wordsOf } from "../../lib/text";
import type { QuestionCase } from "./cases/schema";

type Question = QuestionContent["questions"][number];
type QuestionScorer = Scorer<QuestionCase, QuestionContent>;

const keyOf = (q: Question) => q.options[q.correctIndex] ?? "";

const listWithKeys = (questions: Question[]) =>
  questions
    .map((q, i) =>
      [
        `QUESTION ${i + 1}: ${q.text}`,
        ...q.options.map((option, n) => `${n}. ${option}`),
        `CORRECT: ${keyOf(q)}`,
      ].join("\n"),
    )
    .join("\n\n");

// ─── Code ──────────────────────────────────────────────────

const questionCount: QuestionScorer = {
  name: "question_count",
  by: "code",
  score: ({ options }, { questions }) => [item(questions.length === options.count, `${questions.length} of ${options.count}`)],
};

const distinctOptions: QuestionScorer = {
  name: "distinct_options",
  by: "code",
  score: (_, { questions }) =>
    questions.map((q) => item(new Set(q.options.map((o) => wordsOf(o).join(" "))).size === q.options.length, q.text)),
};

const sourceFaithfulness: QuestionScorer = {
  name: "source_faithfulness",
  by: "code",
  score: ({ passage }, { questions }) =>
    questions.map((q) =>
      // Nothing in the passage supports a Not Given statement.
      keyOf(q) === "Not Given" && !q.sourceText
        ? item(null, "no source needed")
        : item(Boolean(q.sourceText) && containsWords(passage, q.sourceText), q.sourceText),
    ),
};

// ─── Haiku ──────────────────────────────────────────────────

/** Haiku solves each question without the key. It must land on the key, and find no second right option. */
const answerCorrectness: QuestionScorer = {
  name: "answer_correctness",
  by: "haiku",
  score: ({ passage }, { questions }, { ask }) => scoreAnswerKey(`PASSAGE:\n${passage}`, questions, ask),
};

// ─── Claude Code ──────────────────────────────────────────────────

const demandSchema = z.object({
  items: z.array(
    z.object({
      number: z.number().int(),
      evidence: z.enum(["ONE_SENTENCE", "SEVERAL_SENTENCES", "NOT_IN_PASSAGE", "UNKNOWN"]),
      wording: z.enum(["WORD_MATCHING", "PARAPHRASE", "INFERENCE", "UNKNOWN"]),
      reason: z.string().describe("One sentence naming the evidence."),
    }),
  ),
});
export type Demand = Omit<z.infer<typeof demandSchema>["items"][number], "number" | "reason">;

/** Whether what a question demands fits the difficulty the learner chose; null when it cannot be told. */
export function fitsDifficulty(difficulty: Difficulty, { evidence, wording }: Demand): boolean | null {
  if (evidence === "NOT_IN_PASSAGE" || evidence === "UNKNOWN" || wording === "UNKNOWN") return null;
  const deep = evidence === "SEVERAL_SENTENCES" || wording === "INFERENCE";
  if (difficulty === "HARD") return deep;
  if (difficulty === "EASY") return !deep;
  return wording === "PARAPHRASE";
}

const difficultyMatch: QuestionScorer = {
  name: "difficulty_match",
  by: "harness",
  score: async ({ passage, options }, { questions }, { ask }) => {
    // The grader sees neither the prompt's name nor the requested difficulty.
    const { items } = await ask(
      demandSchema,
      `You classify reading comprehension questions by what a reader must do to find the given answer. Judge the correct answer against the passage.
evidence: ONE_SENTENCE when a single sentence holds everything needed; SEVERAL_SENTENCES when information from two or more sentences must be combined; NOT_IN_PASSAGE when the passage has no information.
wording: WORD_MATCHING when the question and answer reuse the passage's content words, even in another order; PARAPHRASE when they express stated content in different words; INFERENCE when the answer is not stated and must be worked out.
Use UNKNOWN when you cannot tell.`,
      `PASSAGE:\n${passage}\n\n${listWithKeys(questions)}`,
    );
    return questions.map((_, i) => {
      const demand = items.find((entry) => entry.number === i + 1);
      return demand
        ? item(fitsDifficulty(options.difficulty, demand), demand.reason, `${demand.evidence}/${demand.wording}`)
        : item(null, "not graded");
    });
  },
};

export const scorers: QuestionScorer[] = [
  questionCount,
  distinctOptions,
  sourceFaithfulness,
  answerCorrectness,
  difficultyMatch,
];
