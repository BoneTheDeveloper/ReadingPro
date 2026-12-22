// The setups the passage suite compares. The first is the app's own; any field a
// variant leaves out keeps the app's value (passageContentTask in
// passage-tasks.ts). For example:
//   { name: "haiku-5.5", overrides: { model: "anthropic/claude-haiku-5.5" } }
//   { name: "short sentences", overrides: { instructions: (current) => `${current}\n- ...` } }
//   { name: "softer tone rule", overrides: { instructions: swap("old text", "new text") } }
import type { AiOverrides } from "@/server/modules/ai-job";
import { appVariant, type Variant } from "../lib/suite";

export const passageVariants: Variant<AiOverrides>[] = [appVariant];
