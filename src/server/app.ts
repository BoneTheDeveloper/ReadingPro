import { Hono } from "hono";
import { requestId } from "hono/request-id";
import { auth } from "@/server/modules/auth";
import { requestContext } from "@/server/middleware/request-context";
import { AppError, onError } from "@/server/lib/errors";
import { passageRoutes } from "@/server/modules/passage";
import { artifactRoutes } from "@/server/modules/artifact";
import { quizRoutes, reviewRoutes, vocabularyRoutes, vocabularySetRoutes } from "@/server/modules/vocabulary";
import { translateRoutes } from "@/server/modules/translate";
import { chatRoutes } from "@/server/modules/chat";
import { wordLookupRoutes } from "@/server/modules/word-lookup";
import { pronunciationRoutes } from "@/server/modules/pronunciation";
import { sepayWebhookRoutes, subscriptionRoutes } from "@/server/modules/subscription";
import type { AppEnv } from "@/server/env";

// Session checks live on each module's router, never here, so /auth/* stays public.
const app = new Hono<AppEnv>()
  .basePath("/api")
  // Before /auth so auth requests get an id and an access log line too.
  .use(requestId())
  .use(requestContext)
  .on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw))
  .route("/passage", passageRoutes)
  .route("/artifact", artifactRoutes)
  .route("/vocabulary", vocabularyRoutes)
  .route("/vocabulary-set", vocabularySetRoutes)
  .route("/review", reviewRoutes)
  .route("/vocabulary-quiz", quizRoutes)
  .route("/translate", translateRoutes)
  .route("/word-lookup", wordLookupRoutes)
  .route("/pronunciation", pronunciationRoutes)
  .route("/ai-chat", chatRoutes)
  .route("/subscription", subscriptionRoutes)
  // Public: called by SePay, authenticated by its API key.
  .route("/webhooks/sepay", sepayWebhookRoutes)
  .notFound((c) => {
    const error = new AppError("route.not_found", `No route for ${c.req.method} ${c.req.path}`);
    c.set("errorReason", error.reason);
    return c.json(error.toBody(), error.status);
  })
  .onError(onError);

export default app;
