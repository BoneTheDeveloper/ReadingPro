import { Hono } from "hono";
import { validate } from "@/server/lib/validate";
import { requireSession } from "@/server/middleware/require-session";
import { PronunciationQuerySchema } from "@/shared/dictionary/pronunciation-schema";
import { getPronunciation } from "./pronunciation-service";
import type { AuthEnv } from "@/server/env";

export const pronunciationRoutes = new Hono<AuthEnv>()
  .use(requireSession)
  .get("/", validate("query", PronunciationQuerySchema), async (c) => {
    return c.json(await getPronunciation(c.req.valid("query").term));
  });
