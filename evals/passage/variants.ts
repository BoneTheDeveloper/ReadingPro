// The setups the passage suite compares. The first is the app's own; any field a
// variant leaves out keeps the app's value (PASSAGE_DEFAULTS and
// buildPassageInstructions in generate.ts). For example:
//   { name: "gpt-4o-mini", overrides: { model: "openai/gpt-4o-mini" } }
//   { name: "extra rule", overrides: { instructions: (current) => `${current}\n- ...` } }
import type { PassageGenerationOverrides } from "@/server/modules/passage/ingestion/generate";
import { appVariant, swap, type Variant } from "../lib/suite";

export const passageVariants: Variant<Omit<PassageGenerationOverrides, "wrapModel">>[] = [
  appVariant,
  {
    name: "drop channel talk",
    overrides: {
      instructions: swap(
        "broken grammar from the source.",
        "broken grammar from the source, or a video's channel talk (greeting viewers, welcoming them back, asking them to like, subscribe or comment).",
      ),
    },
  },
  {
    name: "add nothing new",
    overrides: {
      instructions: swap(
        "- Never invent facts, names, or numbers the source does not state.",
        `- Never invent facts, names, or numbers the source does not state.
- Do not add reasons, examples, opinions, feelings or closing remarks of your own, even when the passage ends up shorter than the target length. Explaining a hard word in simple words is the only addition allowed.`,
      ),
    },
  },
];
