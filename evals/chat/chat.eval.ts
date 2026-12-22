// Study chat evals: one question per case, answered with the chat route's own
// request (without streaming or saving).
//
//   pnpm exec evalite run evals/chat
import { generateText } from "ai";
import { z } from "zod";
import { resolveModel, type AiOverrides } from "@/server/lib/ai-overrides";
import { buildStudyChatRequest, STUDY_CHAT_MODEL } from "@/server/modules/chat/chat-prompts";
import { caseId, loadCases } from "../lib/cases";
import { judgeChatAnswer } from "../lib/judge";
import { check } from "../lib/scorers";
import { defaultVariant, defineSuite, type Variant } from "../lib/suite";

const schema = z.object({
  id: caseId,
  note: z.string(),
  passage: z.object({ title: z.string(), content: z.string().min(1) }),
  language: z.enum(["en", "vi"]),
  question: z.string().min(1),
  expect: z.object({ judge: z.string().min(1) }),
});

// Add variants here to compare models, prompts or temperatures.
const variants: Variant<AiOverrides>[] = [defaultVariant(STUDY_CHAT_MODEL)];

defineSuite({
  name: "study chat",
  cases: loadCases(new URL("./cases/", import.meta.url), schema),
  variants,
  run: async (testCase, overrides) => {
    const request = buildStudyChatRequest({
      passage: { id: testCase.id, ...testCase.passage },
      language: testCase.language,
      messages: [{ role: "user", content: testCase.question }],
    });
    const model = overrides.model || request.model;
    const { text } = await generateText({
      ...request,
      model: resolveModel(model, "chat.answer", overrides),
      system: overrides.instructions || request.system,
      temperature: overrides.temperature ?? request.temperature,
      abortSignal: AbortSignal.timeout(120_000),
    });
    return { answer: text.trim(), model };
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
