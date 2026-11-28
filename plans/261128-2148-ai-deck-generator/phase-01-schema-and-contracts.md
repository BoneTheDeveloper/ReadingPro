---
phase: 1
title: "Phase 1: Schema and contracts"
status: completed
priority: P2
effort: "3h"
dependencies: []
---

# Phase 1: Schema and contracts

## Files

- Create `db/migrations/V7__vocabulary_example_translation.sql`
- Modify `src/shared/vocabulary/schema.ts`, `src/shared/vocabulary/set-schema.ts`
- Modify `src/server/modules/vocabulary/items/vocabulary-item-repository.ts` (columns)

## Steps

1. Back up the database (`pg_dump`, kept outside the repo).
2. V7:
   ```sql
   ALTER TABLE "VocabularyItem" ADD COLUMN "contextTranslation" TEXT;
   -- false: the sentence came from a passage; true: the generator wrote it.
   ALTER TABLE "VocabularyItem" ADD COLUMN "contextGenerated" BOOLEAN NOT NULL DEFAULT false;
   ```
3. `VocabularyItemSchema` gains `contextTranslation: string | null` and `contextGenerated: boolean`.
4. `set-schema.ts`:
   - `VocabularySetGenerateInputSchema` becomes
     `{ parentName: SetNameSchema, sourceSetId?: uuid, size: 1..50 }`.
   - New `GeneratedDeckPreviewSchema`:
     `{ parentName, groups: Array<{ name, items: Array<{ id, term, translation, partofSpeech, contextSentence, contextTranslation, generated: boolean }> }> }`.
   - New `GeneratedDeckConfirmInputSchema`: the preview shape, with each item
     reduced to `{ id, partofSpeech, contextSentence?, contextTranslation? }`.
5. Run `pnpm db:migrate` and `pnpm db:info`.

## Validation

V7 shows Success. `pnpm typecheck`. Existing item tests still pass.
