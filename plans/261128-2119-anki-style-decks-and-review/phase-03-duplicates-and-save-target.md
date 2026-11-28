---
phase: 3
title: "Phase 3: Duplicate warning and deck on save"
status: completed
priority: P1
effort: "4h"
dependencies: [1]
---

# Phase 3: Duplicate warning and deck on save

## Overview

Saving no longer merges silently. A matching term and meaning returns a
duplicate error with the existing items, unless the client says to save anyway.
The save request can name the target deck.

## Files

- Modify `src/shared/vocabulary/schema.ts`
- Modify `src/server/modules/vocabulary/items/vocabulary-item-{repository,service}.ts`
- Modify `src/server/modules/vocabulary/items/vocabulary-item-service.test.ts`

## Contract changes

- `VocabularyInputSchema` gains `vocabularySetId?: uuid` and
  `allowDuplicate?: boolean` (default false).
- New error `vocabulary.duplicate` on create (409) with
  `details.existing: Array<{ id, term, translation, setPath }>`. The same code
  already exists for edit; edit no longer raises it.
- `VocabularyItemSchema` gains `vocabularySetId`.

## Steps

1. Repository: replace the `ON CONFLICT` upsert with a plain `INSERT`; add
   `findItemsByTermAndTranslation(userId, term, translation)`.
2. Service `storeVocabularyItemForUser`:
   - Target deck = `input.vocabularySetId` (must be the caller's) or the default deck.
   - If `!allowDuplicate` and matches exist, throw `vocabulary.duplicate` with them.
   - Insert.
3. Service `updateVocabularyItemForUser`: drop the unique-violation branch.
4. `savedCount` is dropped in V6 (phase 1); the new plain `INSERT` does not set it.
<!-- Updated: Validation Session 1 - savedCount dropped -->

## Tests

- Second save without `allowDuplicate` returns `vocabulary.duplicate` listing the first.
- With `allowDuplicate: true` a second item exists with its own schedule.
- `vocabularySetId` of another user is rejected as `vocabulary_set.not_found`.
- Editing into an existing term and meaning succeeds.

## Validation

`pnpm test src/server/modules/vocabulary/items`, then `pnpm typecheck`.
