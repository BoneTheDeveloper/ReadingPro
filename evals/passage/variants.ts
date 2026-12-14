// The setups the passage eval runs every case with. Each variant shows up as
// its own run in the Evalite UI, so two variants compare models, prompts or
// temperatures on the same cases. Any field left out keeps the app's value
// (PASSAGE_DEFAULTS and buildPassageInstructions in generate.ts).
//
// Add a variant to try something, for example:
//   { name: "gpt-4o-mini", overrides: { model: "openai/gpt-4o-mini" } }
//   { name: "cooler", overrides: { temperature: 0 } }
//   { name: "new prompt", overrides: { instructions: "..." } }
import type { PassageGenerationOverrides } from "@/server/modules/passage/ingestion/generate";

export type PassageVariant = {
  name: string;
  overrides: Omit<PassageGenerationOverrides, "wrapModel">;
  /** Run only this variant while iterating on it. */
  only?: boolean;
};

export const passageVariants: PassageVariant[] = [{ name: "app default", overrides: {} }];
