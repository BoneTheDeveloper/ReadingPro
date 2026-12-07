import { Hono } from "hono";
import { validate } from "@/server/lib/validate";
import { requireSession } from "@/server/middleware/require-session";
import {
  listVocabularyItemsForUser,
  storeVocabularyItemForUser,
  updateVocabularyItemForUser,
} from "./vocabulary-item-service";
import {
  VocabularyIdParamSchema,
  VocabularyInputSchema,
  VocabularyUpdateInputSchema,
} from "@/shared/vocabulary/schema";
import { VocabularyImportInputSchema } from "@/shared/vocabulary/import-schema";
import { VocabularyStatsQuerySchema } from "@/shared/vocabulary/stats-schema";
import {
  CardBuryInputSchema,
  CardDeleteQuerySchema,
  CardDueInputSchema,
  CardGradeInputSchema,
  CardResetInputSchema,
  CardSuspendInputSchema,
} from "@/shared/vocabulary/card-action-schema";
import { importVocabularyForUser } from "./vocabulary-import-service";
import { getVocabularyStatsForUser } from "./vocabulary-stats-service";
import { studySettingsRoutes } from "../settings/study-settings-routes";
import {
  buryCardForUser,
  deleteWordForUser,
  gradeCardForUser,
  previewCardForUser,
  resetCardForUser,
  setCardDueForUser,
  suspendCardForUser,
} from "../review/card-action-service";
import type { AuthEnv } from "@/server/env";

const idParam = validate("param", VocabularyIdParamSchema);

export const vocabularyRoutes = new Hono<AuthEnv>()
  .use(requireSession)
  .get("/", async (c) => {
    return c.json(await listVocabularyItemsForUser(c.var.user.id));
  })
  .post("/", validate("json", VocabularyInputSchema), async (c) => {
    const item = await storeVocabularyItemForUser(c.var.user.id, c.req.valid("json"));
    return c.json(item, 201);
  })
  .post("/import", validate("json", VocabularyImportInputSchema), async (c) => {
    return c.json(await importVocabularyForUser(c.var.user.id, c.req.valid("json")));
  })
  .get("/stats", validate("query", VocabularyStatsQuerySchema), async (c) => {
    return c.json(await getVocabularyStatsForUser(c.var.user.id, c.req.valid("query")));
  })
  // Before "/:id" so "settings" is never read as a word id.
  .route("/settings", studySettingsRoutes)
  .patch("/:id", idParam, validate("json", VocabularyUpdateInputSchema), async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await updateVocabularyItemForUser(c.var.user.id, id, c.req.valid("json")));
  })
  .delete("/:id", idParam, validate("query", CardDeleteQuerySchema), async (c) => {
    const { id } = c.req.valid("param");
    const undoId = await deleteWordForUser(c.var.user.id, id, c.req.valid("query"));
    return undoId ? c.json({ undoId }) : c.body(null, 204);
  })
  // A card id, not a word id: each card of a word has its own schedule.
  .post("/cards/:id/due", idParam, validate("json", CardDueInputSchema), async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await setCardDueForUser(c.var.user.id, id, c.req.valid("json")));
  })
  .post("/cards/:id/reset", idParam, validate("json", CardResetInputSchema), async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await resetCardForUser(c.var.user.id, id, c.req.valid("json")));
  })
  .post("/cards/:id/suspend", idParam, validate("json", CardSuspendInputSchema), async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await suspendCardForUser(c.var.user.id, id, c.req.valid("json")));
  })
  .post("/cards/:id/bury", idParam, validate("json", CardBuryInputSchema), async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await buryCardForUser(c.var.user.id, id, c.req.valid("json").sessionId));
  })
  .post("/cards/:id/grade", idParam, validate("json", CardGradeInputSchema), async (c) => {
    const { id } = c.req.valid("param");
    return c.json(await gradeCardForUser(c.var.user.id, id, c.req.valid("json")));
  })
  .get("/cards/:id/preview", idParam, async (c) => {
    return c.json(await previewCardForUser(c.var.user.id, c.req.valid("param").id));
  });
