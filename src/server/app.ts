import { Hono } from "hono";
import { requestId } from "hono/request-id";
import { auth } from "@/server/modules/auth";
import { requestContext } from "@/server/middleware/request-context";
import { AppError, onError } from "@/server/lib/errors";
import { passageRoutes } from "@/server/modules/passage/passage-routes";
import { artifactRoutes } from "@/server/modules/artifact/artifact-routes";
import { vocabularyRoutes } from "@/server/modules/vocabulary/items/vocabulary-item-routes";
import { vocabularySetRoutes } from "@/server/modules/vocabulary/sets/vocabulary-set-routes";
import { reviewRoutes } from "@/server/modules/vocabulary/review/review-routes";
import { quizRoutes } from "@/server/modules/vocabulary/quiz/quiz-routes";
import { translateRoutes } from "@/server/modules/translate/translate-routes";
import { chatRoutes } from "@/server/modules/chat/chat-routes";
import { wordLookupRoutes } from "@/server/modules/word-lookup/word-lookup-routes";
import { pronunciationRoutes } from "@/server/modules/pronunciation/pronunciation-routes";
import { sepayWebhookRoutes, subscriptionRoutes } from "@/server/modules/subscription/subscription-routes";
import { aiJobAdminRoutes } from "@/server/modules/ai-job/ai-job-routes";
import type { AppEnv } from "@/server/env";

// Session checks live on each module's router, never here, so /auth/* stays public.
const app = new Hono<AppEnv>()
  .basePath("/api")
  // Before /auth so auth requests get an id and an access log line too.
  .use(requestId())
  .use(requestContext)
  .on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw))
  .route("/passages", passageRoutes)
  .route("/artifacts", artifactRoutes)
  .route("/vocabulary-items", vocabularyRoutes)
  .route("/vocabulary-sets", vocabularySetRoutes)
  .route("/review", reviewRoutes)
  .route("/vocabulary-quizzes", quizRoutes)
  .route("/translate", translateRoutes)
  .route("/word-lookups", wordLookupRoutes)
  .route("/pronunciation", pronunciationRoutes)
  .route("/chat-messages", chatRoutes)
  .route("/subscription", subscriptionRoutes)
  .route("/admin/ai", aiJobAdminRoutes)
  // Public: called by SePay, authenticated by its API key.
  .route("/webhooks/sepay", sepayWebhookRoutes)
  .notFound((c) => {
    const error = new AppError("route.not_found", `No route for ${c.req.method} ${c.req.path}`);
    c.set("errorReason", error.reason);
    return c.json(error.toBody(), error.status);
  })
  .onError(onError);

export default app;
