import { Hono } from "hono";
import { validate } from "@/server/lib/validate";
import { requireSession } from "@/server/middleware/require-session";
import { StudySettingsUpdateSchema } from "@/shared/vocabulary/settings-schema";
import type { AuthEnv } from "@/server/env";
import { getStudySettingsForUser, updateStudySettingsForUser } from "./study-settings-service";

export const studySettingsRoutes = new Hono<AuthEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await getStudySettingsForUser(c.var.user.id)))
  .patch("/", validate("json", StudySettingsUpdateSchema), async (c) => {
    return c.json(await updateStudySettingsForUser(c.var.user.id, c.req.valid("json")));
  });
