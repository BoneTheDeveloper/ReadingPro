---
phase: 2
title: "Phase 2: Deck tree API and review scope"
status: completed
priority: P1
effort: "6h"
dependencies: [1]
---

# Phase 2: Deck tree API and review scope

## Overview

Sets become a tree. Listing returns the tree with counts that include subdecks,
sets can be created under a parent and moved, deleting removes the subtree, and
studying a deck includes its descendants.

## Files

- Modify `src/shared/vocabulary/set-schema.ts`
- Modify `src/server/modules/vocabulary/sets/vocabulary-set-{repository,service,routes}.ts`
- Modify `src/server/modules/vocabulary/review/review-{repository,service}.ts`
- Modify `src/server/modules/vocabulary/sets/vocabulary-set-service.test.ts`, `review/review-service.test.ts`

## Contract changes

- `VocabularySetSchema` gains `parentId: uuid | null`, `path: string`
  (`"IELTS::Unit 1"`) and `totals` (New/Learning/Review/Relearning plus `due`)
  summed over the subtree. The existing `progress` and `itemCount` stay as the
  deck's own words. Add `dueCount` (own words with `dueAt <= now`, status not NEW).
- `VocabularySetCreateInputSchema` gains `parentId?: uuid`.
- `VocabularySetUpdateInputSchema` gains `parentId?: uuid | null` (move).
- List order: depth-first, siblings by name, default deck first.

## Steps

1. Repository: `listSetTree(userId)` with one `WITH RECURSIVE` returning every
   set with `depth` and `path`; `listDescendantIds(userId, setId)` (includes the
   set itself).
2. Service:
   - `create`: when `parentId` is given, it must be the caller's.
   - `update` with `parentId`: reject moving the default deck, moving under itself
     or a descendant (`vocabulary_set.cycle`), or a parent that is not the caller's.
   - `delete`: reject the default deck; in one transaction delete words in the
     subtree (their `ReviewLog` rows cascade), then the set (subdecks cascade).
     Return the deleted word count so the client can confirm beforehand via
     `GET /:id` (`totals`).
   - `withItems` builds `totals` by summing children into parents after one pass.
3. Review scope: `listDueCardsForUser(userId, setId)` resolves
   `listDescendantIds` and filters by `vocabularySetId = ANY($ids)`. New-card
   allowance per deck stays as today; when `setId` is given, cap the summed
   fresh cards at the selected deck's remaining `dailyNewLimit`
   (Anki v3 behaviour). `countNewCardsIntroducedSince` takes the id list.
4. `generateVocabularySetForUser` keeps pulling from the default deck only.
5. Error codes: add `vocabulary_set.cycle` to the error catalogue next to the
   existing `vocabulary_set.*` codes.

## Tests

- Tree listing returns `path` and summed `totals`.
- Move into own descendant is rejected; move to root works.
- Delete removes subdecks and their words, and rejects the default deck.
- Due cards for a parent include child cards; the parent's new limit caps the total.

## Validation

`pnpm test src/server/modules/vocabulary`, then `pnpm typecheck`.
