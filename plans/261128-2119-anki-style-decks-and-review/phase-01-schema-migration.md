---
phase: 1
title: "Phase 1: Schema migration"
status: completed
priority: P1
effort: "2h"
dependencies: []
---

# Phase 1: Schema migration

## Overview

Add a parent link to `VocabularySet` and drop the term/meaning uniqueness on
`VocabularyItem`.

## Files

- Create `db/migrations/V6__nested_decks_and_duplicate_words.sql`
- Read `db/migrations/V1__init.sql` (current tables and indexes)
- Modify `src/server/modules/vocabulary/sets/vocabulary-set-repository.ts` (`upsertDefaultSet` conflict target)
- Modify the files that reference `savedCount` (item repository, shared schema, client)

## Steps

1. Back up the database first: `docker compose exec postgres pg_dump -U <user> <db> > backup-pre-v6.sql`
   (keep the file outside the repo).
2. Write `V6`:
   ```sql
   ALTER TABLE "VocabularySet" ADD COLUMN "parentId" UUID;
   ALTER TABLE "VocabularySet" ADD CONSTRAINT "VocabularySet_parentId_fkey"
     FOREIGN KEY ("parentId") REFERENCES "VocabularySet"("id") ON DELETE CASCADE;
   CREATE INDEX "VocabularySet_parentId_idx" ON "VocabularySet"("parentId");

   -- Names are unique among siblings, like Anki's "Parent::Child".
   DROP INDEX "VocabularySet_userId_name_key";
   -- NULLS NOT DISTINCT (Postgres 15+, we run 17) so root names collide too,
   -- and the index stays a plain column target usable by ON CONFLICT.
   CREATE UNIQUE INDEX "VocabularySet_userId_parentId_name_key"
     ON "VocabularySet"("userId", "parentId", "name") NULLS NOT DISTINCT;

   -- The default deck stays at the top level.
   ALTER TABLE "VocabularySet" ADD CONSTRAINT "VocabularySet_default_is_root"
     CHECK (NOT "isDefault" OR "parentId" IS NULL);

   -- The same word and meaning may be saved more than once; the app warns instead.
   DROP INDEX "VocabularyItem_userId_term_translation_key";
   CREATE INDEX "VocabularyItem_userId_term_idx" ON "VocabularyItem"("userId", "term");

   -- Duplicates are separate items now, so the merge counter has no meaning.
   ALTER TABLE "VocabularyItem" DROP COLUMN "savedCount";
   ```
<!-- Updated: Validation Session 1 - NULLS NOT DISTINCT index, drop savedCount -->
3. `ON DELETE CASCADE` on the parent only removes subdeck rows. Words are removed
   by the service in phase 2, because `VocabularyItem.vocabularySetId` is
   `ON DELETE NO ACTION` and must stay that way so a stray delete cannot orphan words.
4. In the same change, update `upsertDefaultSet` in
   `src/server/modules/vocabulary/sets/vocabulary-set-repository.ts` to
   `ON CONFLICT ("userId", "parentId", "name")`. Its old target `("userId", "name")`
   has no matching index after V6 and would fail at runtime.
5. Remove `savedCount` from the item repository row type and column list, the
   shared schema, and any client display (grep `savedCount`).
6. Run `pnpm db:migrate`, then `pnpm db:info` to confirm V6 applied.

## Validation

- `pnpm db:info` lists V6 as Success.
- Inserting two items with the same term and translation succeeds.
- A fresh user still gets the default deck (`ensureDefaultSetForUser`).
- Two sibling decks with the same name fail; the same name under different
  parents succeeds.

## Rollback

Restore from the backup. Flyway here is forward-only, so a fix is a `V7`.
