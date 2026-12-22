// Study chat evals: one question per case, answered by the chat route's own
// task (without streaming or saving).
import { z } from "zod";
import { runAiTask, type AiOverrides } from "@/server/modules/ai-job";
import { studyChatTask } from "@/server/modules/chat/chat-tasks";
import { caseId, loadCases } from "../lib/cases";
import { judgeChatAnswer } from "../lib/judge";
import { check } from "../lib/scorers";
import { appVariant, defineSuite, type Variant } from "../lib/suite";

const schema = z.object({
  id: caseId,
  note: z.string(),
  passage: z.object({ title: z.string(), content: z.string().min(1) }),
  language: z.enum(["en", "vi"]),
  question: z.string().min(1),
  expect: z.object({ judge: z.string().min(1) }),
});

// Add variants here to compare models, prompts or temperatures.
const variants: Variant<AiOverrides>[] = [appVariant];

defineSuite({
  name: "chat",
  cases: loadCases(new URL("./cases/", import.meta.url), schema),
  variants,
  run: async (testCase, overrides) => {
    const answer = await runAiTask(
      studyChatTask,
      {
        passage: { id: testCase.id, ...testCase.passage },
        language: testCase.language,
        messages: [{ role: "user", content: testCase.question }],
      },
      { overrides },
    );
    return { answer: answer.trim(), model: overrides.model || studyChatTask.model };
  },
  checkNames: ["plain_text_format"],
  // The interface shows plain text, so the prompt forbids Markdown.
  check: (_testCase, { answer }) => [
    check("plain_text_format", /\*|^\s*#|`|^\s*[-•] /m.test(answer) ? ["contains Markdown"] : [], "plain text"),
  ],
  judge: {
    criteria: ["faithfulness", "answer_relevancy", "language_match"],
    run: (testCase, { answer }, model) =>
      judgeChatAnswer(
        {
          passage: testCase.passage.content,
          question: testCase.question,
          language: testCase.language,
          expectation: testCase.expect.judge,
          answer,
        },
        model,
      ),
  },
});
