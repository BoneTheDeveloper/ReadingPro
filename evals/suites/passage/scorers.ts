// The criteria for a generated passage. Each one scores the whole passage.
import { z } from "zod";
import { criterion, fromVerdict } from "../../lib/judge";
import { checked, perOutput, type Scorer } from "../../lib/scorer";
import { countWords, fold } from "../../lib/text";
import type { PassageCase } from "./cases/schema";

type Passage = { title: string | null; content: string };
type PassageScorer = Scorer<PassageCase, Passage>;

// ─── Code ──────────────────────────────────────────────────

/**
 * The accepted word range: the case's own, or targetWords +/-15% as the prompt
 * asks. The prompt also forbids padding a source that has less content than
 * the target, so a shorter source lowers the floor to 70% of its own length.
 */
function lengthWindow(testCase: PassageCase): { min: number; max: number } {
  if (testCase.expect.length) return testCase.expect.length;
  const target = testCase.options.targetWords;
  const floor = Math.min(target * 0.85, countWords(testCase.text) * 0.7);
  return { min: Math.round(floor), max: Math.round(target * 1.15) };
}

const lengthInRange: PassageScorer = {
  name: "length_in_range",
  by: "code",
  score: (testCase, { content }) => {
    const words = countWords(content);
    const { min, max } = lengthWindow(testCase);
    const detail = `${words} words, expected ${min}-${max}`;
    return checked(words >= min && words <= max ? [] : [detail], detail);
  },
};

/** An item may list accepted spellings separated by "|", such as "27%|27 percent". */
const completeness: PassageScorer = {
  name: "completeness",
  by: "code",
  score: ({ expect }, { content }) => {
    const text = fold(content);
    const missing = expect.mustKeep.filter((kept) => !kept.split("|").some((spelling) => text.includes(fold(spelling.trim()))));
    return checked(missing.map((kept) => `missing: ${kept}`), "all kept");
  },
};

const forbiddenContent: PassageScorer = {
  name: "forbidden_content",
  by: "code",
  score: ({ expect }, { content }) => {
    // Padded with spaces so a pattern like " um " also matches at either end.
    const text = ` ${fold(content).replace(/\s+/g, " ")} `;
    return checked(expect.mustNotContain.filter((banned) => text.includes(fold(banned))).map((banned) => `found: ${banned}`), "none found");
  },
};

/** The prompt asks for the passage only: no markdown, title, preamble or commentary. */
const plainTextFormat: PassageScorer = {
  name: "plain_text_format",
  by: "code",
  score: (_, { content }) => {
    const problems: string[] = [];
    if (/^\s*#/m.test(content)) problems.push("markdown heading");
    if (/\*\*|__|^\s*[-*] /m.test(content)) problems.push("markdown emphasis or list");
    if (/^\s*(title|here is|here's|sure)\b/i.test(content)) problems.push("title or preamble");
    return checked(problems, "plain prose");
  },
};

const titleFormat: PassageScorer = {
  name: "title_format",
  by: "code",
  score: (_, { title, content }) => {
    const problems: string[] = [];
    if (!title) problems.push("no title");
    if (title && title.length > 100) problems.push("too long");
    if (title && /[*#"]|title:/i.test(title)) problems.push("has markup");
    if (/^\s*title\s*:/im.test(content)) problems.push("title line inside the passage");
    return checked(problems, title ?? "");
  },
};

// ─── Haiku ─────────────────────────────────────────────────

const judgementSchema = z.object({
  difficulty_kept: criterion("Is it about as difficult to read as the source, neither simplified nor made harder?"),
  fluency: criterion("Is the English grammatical, natural and coherent from sentence to sentence?"),
  tone_match: criterion("Does the passage use the requested tone?"),
  faithfulness: criterion("Does it avoid new claims about people, events or numbers that the source does not state?"),
  task_requirements: criterion("Does it meet the case-specific expectation?"),
});

const INSTRUCTIONS = `You grade English reading passages that an app wrote for language learners.
You receive the source text, the options the learner chose, a case-specific expectation, and the generated passage.
Be strict and literal.
Never judge length: code checks it, and a passage may be much shorter than the target when its source is short.
For difficulty, compare vocabulary and sentence structure. Cleaning up spoken language and the changes the requested tone needs are allowed. Compare a translated passage with how difficult the source is for its own readers.
A passage translated from another language is faithful when it keeps the meaning; translation itself is not a change of facts.
For faithfulness, explaining a word or an idea for the learner is allowed. Any new claim about people, events or numbers fails.`;

/** One call grades all five criteria, to keep the cost of the longest inputs down. */
const judgement = perOutput(({ options, expect, sourceType, text }: PassageCase, { content }: Passage, { ask }) =>
  ask(
    judgementSchema,
    INSTRUCTIONS,
    [
      `REQUESTED OPTIONS: tone ${options.tone}.`,
      `CASE EXPECTATION: ${expect.judge}`,
      `SOURCE (${sourceType}):\n${text}`,
      `GENERATED PASSAGE:\n${content}`,
    ].join("\n\n"),
  ),
);

const judged = (name: "difficulty_kept" | "fluency" | "faithfulness" | "tone_match" | "task_requirements"): PassageScorer => ({
  name,
  by: "haiku",
  score: async (...args) => [fromVerdict((await judgement(...args))[name])],
});

export const scorers: PassageScorer[] = [
  lengthInRange,
  completeness,
  forbiddenContent,
  plainTextFormat,
  titleFormat,
  judged("difficulty_kept"),
  judged("fluency"),
  judged("faithfulness"),
  judged("tone_match"),
  judged("task_requirements"),
];
