import { Hono } from "hono";
import { validate } from "@/server/lib/validate";
import { requireSession } from "@/server/middleware/require-session";
import {
  deleteVocabularyItemForUser,
  listVocabularyItemsForUser,
  listVocabularyStatsForUser,
  storeVocabularyItemForUser,
  updateVocabularyItemForUser,
} from "./vocabulary-item-service";
import {
  VocabularyIdParamSchema,
  VocabularyInputSchema,
  VocabularyUpdateInputSchema,
} from "@/shared/vocabulary/schema";
import { VocabularyImportInputSchema } from "@/shared/vocabulary/import-schema";
import { importVocabularyForUser } from "./vocabulary-import-service";
import type { AuthEnv } from "@/server/env";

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
  .get("/stats", async (c) => {
    return c.json(await listVocabularyStatsForUser(c.var.user.id));
  })
  .patch(
    "/:id",
    validate("param", VocabularyIdParamSchema),
    validate("json", VocabularyUpdateInputSchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const updated = await updateVocabularyItemForUser(c.var.user.id, id, c.req.valid("json"));
      return c.json(updated);
    },
  )
  .delete("/:id", validate("param", VocabularyIdParamSchema), async (c) => {
    await deleteVocabularyItemForUser(c.var.user.id, c.req.valid("param").id);
    return c.body(null, 204);
  });
