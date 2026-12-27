// Study chat evals: one question per case, answered by the chat route's own
// task (without streaming or saving).
import { runAiTask } from "@/server/modules/ai-job";
import { studyChatTask } from "@/server/modules/chat/chat-tasks";
import { loadCases } from "../../lib/cases";
import { defineSuite } from "../../lib/suite";
import { caseSchema } from "./cases/schema";
import { scorers } from "./scorers";
import { variants } from "./variants";

defineSuite({
  name: "chat",
  cases: loadCases(new URL("./cases/", import.meta.url), caseSchema),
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
  scorers,
});
