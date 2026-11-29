import { Hono } from "hono";
import { validate } from "@/server/lib/validate";
import { requireSession } from "@/server/middleware/require-session";
import {
  endReviewSessionForUser,
  listDueCardsForUser,
  rateCardForUser,
  startReviewSessionForUser,
  undoForUser,
} from "./review-service";
import {
  ReviewDueQuerySchema,
  ReviewRatingInputSchema,
  ReviewSessionCreateInputSchema,
  ReviewSessionIdParamSchema,
  ReviewUndoInputSchema,
} from "@/shared/vocabulary/review-schema";
import type { AuthEnv } from "@/server/env";

export const reviewRoutes = new Hono<AuthEnv>()
  .use(requireSession)
  .get("/due", validate("query", ReviewDueQuerySchema), async (c) => {
    return c.json(await listDueCardsForUser(c.var.user.id, c.req.valid("query").setId));
  })
  .post("/sessions", validate("json", ReviewSessionCreateInputSchema), async (c) => {
    const session = await startReviewSessionForUser(c.var.user.id, c.req.valid("json").setId);
    return c.json(session, 201);
  })
  .post(
    "/sessions/:id/ratings",
    validate("param", ReviewSessionIdParamSchema),
    validate("json", ReviewRatingInputSchema),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await rateCardForUser(c.var.user.id, id, c.req.valid("json")));
    },
  )
  .post(
    "/sessions/:id/undo",
    validate("param", ReviewSessionIdParamSchema),
    validate("json", ReviewUndoInputSchema),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await undoForUser(c.var.user.id, id, c.req.valid("json").undoId));
    },
  )
  .patch("/sessions/:id", validate("param", ReviewSessionIdParamSchema), async (c) => {
    return c.json(await endReviewSessionForUser(c.var.user.id, c.req.valid("param").id));
  });
