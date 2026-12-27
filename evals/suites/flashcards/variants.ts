// The setups the flashcards suite compares. A variant writes out only what it changes:
// model, temperature or instructions (a whole prompt). docs/eval/README.md has an example.
import { appVariant, type Variant } from "../../lib/suite";

export const variants: Variant[] = [appVariant];
