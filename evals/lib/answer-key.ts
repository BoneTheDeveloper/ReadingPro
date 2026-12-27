// Checks an answer key by solving the questions blind. The solver never sees
// the key, so it cannot simply agree with it.
import { z } from "zod";
import { type Ask, item, type ItemScore } from "./scorer";

const solutionSchema = z.object({
  answers: z.array(
    z.object({
      number: z.number().int().describe("The number of the question."),
      answerIndex: z.number().int().describe("0-based index of the best option."),
      alsoCorrect: z
        .array(z.number().int())
        .describe("Indexes of other options a fair teacher would have to mark correct too. Usually empty."),
      reason: z.string().describe("One sentence."),
    }),
  ),
});

type Solution = z.infer<typeof solutionSchema>["answers"][number];

export type KeyedQuestion = { text: string; options: string[]; correctIndex: number };

async function solveQuestions(
  context: string,
  questions: KeyedQuestion[],
  ask: Ask,
): Promise<Solution[]> {
  const { answers } = await ask(
    solutionSchema,
    `You solve multiple-choice questions for English learners. Answer every question, using only the material given.
List another option as also correct only when marking a learner wrong for choosing it would be unfair.
An option that is merely related, weaker, less natural or less likely is not correct.`,
    [
      context,
      ...questions.map(
        (q, i) => `QUESTION ${i + 1}: ${q.text}\n${q.options.map((option, n) => `${n}. ${option}`).join("\n")}`,
      ),
    ].join("\n\n"),
  );
  return answers;
}

/** Passes when the solver lands on the key and finds no second right option. An unanswered question fails. */
export function compareWithKey({ text, options, correctIndex }: KeyedQuestion, solution: Solution | undefined): ItemScore {
  const problems: string[] = [];
  if (solution?.answerIndex !== correctIndex) {
    const solved = solution ? `"${options[solution.answerIndex]}"` : "nothing";
    problems.push(`key "${options[correctIndex]}", solver ${solved}`);
  }
  const others = (solution?.alsoCorrect ?? []).filter((n) => n !== solution?.answerIndex && options[n]);
  if (others.length) problems.push(`also correct: ${others.map((n) => `"${options[n]}"`).join(", ")}`);
  return item(problems.length === 0, problems.length ? `"${text}": ${problems.join("; ")} (${solution?.reason})` : text);
}

/** The app shuffles options at random; a fixed order lets the judge's answers be cached. */
export function sortOptions<Q extends { options: string[]; correctIndex: number }>(question: Q): Q {
  const options = [...question.options].sort();
  return { ...question, options, correctIndex: options.indexOf(question.options[question.correctIndex]!) };
}

/** Scores every question. Shuffle or sort the options first, so the key's usual place gives nothing away. */
export async function scoreAnswerKey(context: string, questions: KeyedQuestion[], ask: Ask): Promise<ItemScore[]> {
  const solutions = await solveQuestions(context, questions, ask);
  return questions.map((question, i) => compareWithKey(question, solutions.find((s) => s.number === i + 1)));
}
