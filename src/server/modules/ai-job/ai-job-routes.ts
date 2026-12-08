import { Hono } from "hono";
import { validate } from "@/server/lib/validate";
import { requireAdmin } from "@/server/middleware/require-admin";
import { requireSession } from "@/server/middleware/require-session";
import { AiOverviewQuerySchema } from "@/shared/ai-job/overview";
import { getAiOverview } from "./ai-job-overview-service";
import type { AuthEnv } from "@/server/env";

/** Admin only: AI call and job tracking across all users. */
export const aiJobAdminRoutes = new Hono<AuthEnv>()
  .use(requireSession, requireAdmin)
  .get("/overview", validate("query", AiOverviewQuerySchema), async (c) => {
    return c.json(await getAiOverview(c.req.valid("query").window));
  });
