import { defineAiTask } from "@/server/modules/ai-job";
import type { PassageGenerationOptions } from "@/shared/passage/schema";

const LEVEL: Record<PassageGenerationOptions["targetLevel"], string> = {
  AUTO: "suitable for CEFR B1-B2 readers",
  A2: "at CEFR A2: short sentences, the 2,000 most common words, present/past simple, explain any unavoidable hard word in simple words",
  B1: "at CEFR B1: clear sentences, everyday vocabulary, occasional less common words made clear by context",
  B2: "at CEFR B2: varied sentence structures and a wider vocabulary, still clear and direct",
  C1: "at CEFR C1: natural, rich vocabulary and complex sentences as in quality native writing",
};

const TONE: Record<PassageGenerationOptions["tone"], string> = {
  NEUTRAL: "neutral and informative",
  CONVERSATIONAL: "friendly and conversational, as if explaining to a friend (still no slang the learner would not know)",
  ACADEMIC: "formal and academic, precise wording, no contractions",
  STORYTELLING: "narrative storytelling with a clear sequence of events and vivid but simple description",
  JOURNALISTIC: "journalistic news style: most important information first, factual, concise",
};

const FIDELITY: Record<PassageGenerationOptions["fidelity"], string> = {
  FREE: "Rewrite completely: do not preserve original wording, sentence structure or order. The result should read like a new passage written for learners.",
  CLOSE: "Stay close to the source: keep its ideas, their order and its examples; simplify and fix the wording, but do not add or drop points.",
};

/** About one paragraph per 120 words, at least 2. */
const paragraphs = (words: number) => Math.max(2, Math.round(words / 120));

/**
 * Rewrites/translates the source into an English reading passage. The fixed
 * rules stay constant; level, tone, length and fidelity come from the options
 * the user picked on import (defaults match the original B1–B2 neutral rewrite).
 * The answer is plain text, read with `splitTitle`: a whole passage inside a
 * JSON string would be lost to one formatting slip.
 */
export const passageContentTask = defineAiTask({
  name: "passage.content",
  model: "deepseek/deepseek-v4.1-flash-1214",
  temperature: 0.3,
  timeoutMs: () => 170_000,
  instructions: ({ options }: { source: string; options: PassageGenerationOptions }) => `You are an English reading passage generator for language learners.

INPUT: A text passage (may be in English, Vietnamese, or another language).
OUTPUT: An English reading passage optimized for English learners.

Rules:
- ${FIDELITY[options.fidelity]}
- If source is non-English, translate the meaning into natural, clear English.
- Keep these elements from the source:
  * Proper nouns, names, and titles
  * Specific dates, numbers, and technical terms that carry meaning
  * Key vocabulary words marked with [brackets] in the source (keep these in brackets)
- Do NOT keep: transcription artifacts (um, uh, er), run-on sentences, broken grammar from the source, or a video's channel talk (greeting viewers, welcoming them back, asking them to like, subscribe or comment).
- Never invent facts, names, or numbers the source does not state.
- Do not add reasons, examples, opinions, feelings or closing remarks of your own, even when the passage ends up shorter than the target length. Explaining a hard word in simple words is the only addition allowed.
- Language level: ${LEVEL[options.targetLevel]}.
- Tone: ${TONE[options.tone]}.
- Length: about ${options.targetWords} words (between ${Math.round(options.targetWords * 0.85)} and ${Math.round(options.targetWords * 1.15)}), in roughly ${paragraphs(options.targetWords)} paragraphs — unless the source has less content than that; never pad.
- Each paragraph has one clear topic; separate paragraphs with a blank line.

Return exactly this, with no preamble, no commentary and no markdown:
TITLE: <a concise English title for the passage, at most 10 words>

<the passage>`,
  prompt: ({ source }) => source,
});
