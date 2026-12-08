import { Hono } from "hono";
import { validate } from "@/server/lib/validate";
import { requireSession } from "@/server/middleware/require-session";
import {
  QuizApplyInputSchema,
  QuizCreateInputSchema,
  QuizIdParamSchema,
  QuizProgressInputSchema,
} from "@/shared/vocabulary/quiz-schema";
import type { AuthEnv } from "@/server/env";
import {
  applyQuizForUser,
  createQuizForUser,
  getQuizForUser,
  listQuizzesForUserSummary,
  retryQuizForUser,
  saveQuizProgressForUser,
} from "./quiz-service";

export const quizRoutes = new Hono<AuthEnv>()
  .use(requireSession)
  .get("/", async (c) => {
    return c.json(await listQuizzesForUserSummary(c.var.user.id));
  })
  .post("/", validate("json", QuizCreateInputSchema), async (c) => {
    // Accepted: the questions are written in the background.
    return c.json(await createQuizForUser(c.var.user.id, c.req.valid("json")), 202);
  })
  .get("/:id", validate("param", QuizIdParamSchema), async (c) => {
    return c.json(await getQuizForUser(c.var.user.id, c.req.valid("param").id));
  })
  .patch("/:id/progress", validate("param", QuizIdParamSchema), validate("json", QuizProgressInputSchema), async (c) => {
    await saveQuizProgressForUser(c.var.user.id, c.req.valid("param").id, c.req.valid("json"));
    return c.body(null, 204);
  })
  .post("/:id/retry", validate("param", QuizIdParamSchema), async (c) => {
    return c.json(await retryQuizForUser(c.var.user.id, c.req.valid("param").id), 202);
  })
  .post("/:id/apply", validate("param", QuizIdParamSchema), validate("json", QuizApplyInputSchema), async (c) => {
    return c.json(await applyQuizForUser(c.var.user.id, c.req.valid("param").id, c.req.valid("json")));
  });
