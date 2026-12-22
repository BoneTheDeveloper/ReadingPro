// Passage generation evals: every case in ./cases runs through the real
// generation code (real models, no database), then code checks and a judge.
import { resolveAiTask } from "@/server/modules/ai-job/ai-task";
import { generatePassageContent } from "@/server/modules/passage/ingestion/generate";
import { passageContentTask } from "@/server/modules/passage/ingestion/passage-tasks";
import { normalizeSource } from "@/server/modules/passage/ingestion/preprocess";
import { passageGenerationOptionsSchema } from "@/shared/passage/schema";
import { loadCases } from "../lib/cases";
import { JUDGE_MODEL, judgePassage } from "../lib/judge";
import { passageCaseSchema } from "../lib/passage-case";
import { check, countWords, runChecks } from "../lib/scorers";
import { defineSuite } from "../lib/suite";
import { passageVariants } from "./variants";

defineSuite({
  name: "passage",
  cases: loadCases(new URL("./cases/", import.meta.url), passageCaseSchema),
  variants: passageVariants,
  run: async (testCase, overrides) => {
    const options = passageGenerationOptionsSchema.parse(testCase.options);
    const source = normalizeSource(testCase.sourceType, testCase.text);
    const { title, content } = await generatePassageContent(source, options, { overrides });
    return {
      content,
      title,
      words: countWords(content),
      setup: {
        ...resolveAiTask(passageContentTask, { source, options }, overrides),
        judgeModel: JUDGE_MODEL,
      },
    };
  },
  checkNames: ["length_in_range", "completeness", "forbidden_content", "plain_text_format", "title_format"],
  check: (testCase, { content, title }) => [
    ...runChecks(content, testCase),
    check(
      "title_format",
      [
        !title && "no title",
        title && title.length > 100 && "too long",
        title && /[*#"]|title:/i.test(title) && "has markup",
        /^\s*title\s*:/im.test(content) && "title line inside the passage",
      ].filter((problem) => typeof problem === "string"),
      title ?? "",
    ),
  ],
  judge: {
    criteria: ["cefr_simplicity", "fluency", "faithfulness", "tone_match", "task_requirements"],
    run: (testCase, output, model) => judgePassage(testCase, output.content, model),
  },
  columns: (testCase, output) => [
    { label: "Source type", value: testCase.sourceType },
    {
      label: "Requested options",
      value: `${testCase.options.targetLevel} · ${testCase.options.tone} · ${testCase.options.targetWords}w`,
    },
    { label: "Title", value: output.title ?? "-" },
    { label: "Word count", value: output.words },
  ],
});
