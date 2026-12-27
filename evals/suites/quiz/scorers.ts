// The criteria for a vocabulary quiz, one block each. All but the first score
// every question.
import type { QuizQuestion } from "@/shared/vocabulary/quiz-schema";
import { scoreAnswerKey } from "../../lib/answer-key";
import { criterionPerItem, fromVerdict } from "../../lib/judge";
import { item, type Scorer } from "../../lib/scorer";
import { containsForm, countWords } from "../../lib/text";
import type { QuizCase } from "./cases/schema";

type QuizScorer = Scorer<QuizCase, { questions: QuizQuestion[] }>;

const keyOf = (q: QuizQuestion) => q.options[q.correctIndex] ?? "";

// ─── Code ──────────────────────────────────────────────────

/** Scored per word: the app drops malformed questions, which leaves a word without one. */
const questionPerWord: QuizScorer = {
  name: "question_per_word",
  by: "code",
  score: ({ words }, { questions }) => words.map((w) => item(questions.some((q) => q.term === w.term), w.term)),
};

/** The prompt allows a cloze sentence at most this many words. */
const CLOZE_WORDS = 20;
const clozeFormat: QuizScorer = {
  name: "cloze_format",
  by: "code",
  score: (_, { questions }) =>
    questions.map((q) => {
      if (q.type !== "cloze") return item(null, "not a cloze");
      const problems: string[] = [];
      if (!containsForm(keyOf(q), q.term)) problems.push(`"${keyOf(q)}" is not the term "${q.term}"`);
      if (countWords(q.stem) > CLOZE_WORDS) problems.push(`${countWords(q.stem)} words`);
      return item(problems.length === 0, problems.join("; ") || q.stem);
    }),
};

// ─── Haiku ─────────────────────────────────────────────────

const answerCorrectness: QuizScorer = {
  name: "answer_correctness",
  by: "haiku",
  score: (_, { questions }, { ask }) =>
    scoreAnswerKey(
      "A vocabulary review quiz for a Vietnamese learner of English. When a question is only an English term, choose its Vietnamese meaning.",
      questions.map((q) => ({ text: q.stem, options: q.options, correctIndex: q.correctIndex })),
      ask,
    ),
};

const explanationCorrectness: QuizScorer = {
  name: "explanation_correctness",
  by: "haiku",
  score: async ({ words }, { questions }, { ask }) => {
    const { items } = await ask(
      criterionPerItem,
      "You check the explanations in a vocabulary quiz for Vietnamese learners of English. For every question, decide whether its explanation is written in Vietnamese, is true, and explains why the correct answer is right. Be strict: a wrong meaning or a reason that does not fit the correct answer fails. Quoting English words is fine.",
      questions
        .map((q, i) =>
          [
            `QUESTION ${i + 1}: ${q.stem}`,
            `TERM: ${q.term} (${words.find((w) => w.term === q.term)?.translation})`,
            ...q.options.map((option) => `- ${option}`),
            `CORRECT: ${keyOf(q)}`,
            `EXPLANATION: ${q.explanationVi}`,
          ].join("\n"),
        )
        .join("\n\n"),
    );
    return questions.map((_q, i) => fromVerdict(items.find((entry) => entry.number === i + 1)));
  },
};

export const scorers: QuizScorer[] = [
  questionPerWord,
  clozeFormat,
  answerCorrectness,
  explanationCorrectness,
];
