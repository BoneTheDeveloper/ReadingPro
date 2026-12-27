// Flashcard evals: the app's flashcard prompt on the cases in ./cases.
import { generateFlashcards } from "@/server/modules/artifact/artifact-generator";
import { loadCases } from "../../lib/cases";
import { defineSuite } from "../../lib/suite";
import { caseSchema } from "./cases/schema";
import { scorers } from "./scorers";
import { variants } from "./variants";

defineSuite({
  name: "flashcards",
  cases: loadCases(new URL("./cases/", import.meta.url), caseSchema),
  variants,
  run: ({ passage, options }, overrides) => generateFlashcards(passage, options, { overrides }),
  scorers,
});
