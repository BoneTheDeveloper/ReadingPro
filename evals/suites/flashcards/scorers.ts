// The criteria for generated flashcards, one block each.
import { z } from "zod";
import type { FlashcardContent } from "@/shared/studio/artifact";
import { criterionPerItem, fromVerdict } from "../../lib/judge";
import { item, type Scorer } from "../../lib/scorer";
import { containsForm, containsWords } from "../../lib/text";
import type { FlashcardCase } from "./cases/schema";

type FlashcardScorer = Scorer<FlashcardCase, FlashcardContent>;

const isIdea = ({ options }: FlashcardCase) => options.contentType === "CONCEPT";

const cardCount: FlashcardScorer = {
  name: "card_count",
  by: "code",
  score: ({ options }, { cards }) => [item(cards.length === options.count, `${cards.length} of ${options.count}`)],
};

const frontFaithfulness: FlashcardScorer = {
  name: "front_faithfulness",
  by: "code",
  // The front of an idea card is a question or a term of the writer's own.
  score: (testCase, { cards }) =>
    cards.map((c) => (isIdea(testCase) ? item(null) : item(containsForm(testCase.passage, c.front), c.front))),
};

const exampleFromPassage: FlashcardScorer = {
  name: "example_from_passage",
  by: "code",
  score: ({ passage }, { cards }) =>
    cards.map((c) => (c.example ? item(containsWords(passage, c.example), c.example) : item(null, "no example"))),
};

/** Word cards carry the sentence the word came from; idea cards have none. */
const hasExample: FlashcardScorer = {
  name: "has_example",
  by: "code",
  score: (testCase, { cards }) => cards.map((c) => (isIdea(testCase) ? item(null) : item(Boolean(c.example), c.front))),
};

const meaningCorrectness: FlashcardScorer = {
  name: "meaning_correctness",
  by: "haiku",
  score: async ({ passage }, { cards }, { ask }) => {
    const { items } = await ask(
      criterionPerItem,
      "You check flashcards made for English learners. For every card, decide whether its back is correct for its front as used in the passage. Be strict: a wrong or misleading meaning fails.",
      [`PASSAGE:\n${passage}`, ...cards.map((c, i) => `CARD ${i + 1}\nfront: ${c.front}\nback: ${c.back}`)].join("\n\n"),
    );
    return cards.map((_, i) => fromVerdict(items.find((entry) => entry.number === i + 1)));
  },
};

const frontsSchema = z.object({
  cards: z.array(
    z.object({ number: z.number().int(), kind: z.enum(["WORD", "FIXED_EXPRESSION", "SENTENCE_FRAGMENT", "UNKNOWN"]) }),
  ),
});
const notFragment: FlashcardScorer = {
  name: "not_fragment",
  by: "harness",
  score: async (testCase, { cards }, { ask }) => {
    if (isIdea(testCase)) return cards.map(() => item(null));
    const graded = await ask(
      frontsSchema,
      `Classify every English flashcard front.
WORD: a single word or compound noun. FIXED_EXPRESSION: a collocation, phrasal verb or idiom that a learner's or collocations dictionary would list. SENTENCE_FRAGMENT: a free combination of words cut from a sentence. Use UNKNOWN when you cannot tell.`,
      cards.map((c, i) => `${i + 1}. ${c.front}`).join("\n"),
    );
    return cards.map((c, i) => {
      const kind = graded.cards.find((entry) => entry.number === i + 1)?.kind ?? "UNKNOWN";
      return item(kind === "UNKNOWN" ? null : kind !== "SENTENCE_FRAGMENT", c.front, kind);
    });
  },
};

export const scorers: FlashcardScorer[] = [
  cardCount,
  frontFaithfulness,
  hasExample,
  exampleFromPassage,
  meaningCorrectness,
  notFragment,
];
