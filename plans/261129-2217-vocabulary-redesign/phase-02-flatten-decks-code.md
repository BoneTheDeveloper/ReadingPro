# Phase 2: Remove nested decks in code

## Requirements
Every reference to `parentId`, deck trees, `path`, `totals`, `SET_MAX_DEPTH`, per-deck `dailyNewLimit` goes; a flattening helper is shared by import and generator.

## Files and steps
Shared
- `src/shared/vocabulary/set-schema.ts`: drop `parentId`, `path`, `totals`, `dailyNewLimit`, `SET_MAX_DEPTH`, `SET_DAILY_NEW_LIMIT_MAX`; create input loses `parentId`; update input only `name`. Keep `SET_PATH_SEPARATOR` and the `::` rule (A13). Add `flattenDeckPath(path: string): string` (segments trimmed, joined ` - `, sliced to `SET_NAME_MAX`) in new `src/shared/vocabulary/deck-name.ts` + `deck-name.test.ts`.
- `src/shared/vocabulary/import-schema.ts`: `DeckPathSchema` -> `deckName` transformed with `flattenDeckPath`, piped to `SetNameSchema`; result `decksCreated` holds names.
- `src/shared/vocabulary/schema.ts`: duplicate details `setPath` -> `setName`.

Server
- `sets/vocabulary-set-repository.ts`: `SET_COLUMN_NAMES` without `parentId`/`dailyNewLimit`; delete `listSetTree`, `listDescendantIds`; `createSet`/`findOrCreateSet(userId, name, db)` with `ON CONFLICT ("userId","name")`; `upsertDefaultSet` conflict target same; `updateSet` name only; `listSets` ordered default first then `lower(name)`.
- `sets/vocabulary-set-service.ts`: `loadSets` without tree roll-up (`requireRoomUnder`, `requireValidParent`, `depthOf` deleted); delete removes one deck's words.
- `items/vocabulary-import-service.ts`: `resolveDeck` becomes a single `findOrCreateSet` by flattened name with a per-import cache.
- `items/vocabulary-item-service.ts` (`rejectDuplicate`): use set name.
- `generate/deck-generator-service.ts:86-113`: each group -> `findOrCreateSet(flattenDeckPath(parent + '::' + group))`; no parent deck created; return `VocabularySet[]` of the group decks (A14). Update shared response schema and `api/set-mutations.ts` consumer.
- `review/review-service.ts:79-120`: study exactly one deck or all decks; remove `listDescendantIds`. To keep this phase self-contained, read the new-card limit from `findUserSettings` (extend `user-settings-repository.ts` `SELECT` with `"dailyNewLimit"`), applied user-wide.
- `src/client/lib/api/error-message.ts`: remove `vocabulary_set.too_deep`, `vocabulary_set.cycle`; keep separator message.

Client (minimum so it typechecks; visual redesign is phase 6)
- Delete `lib/deck-tree.ts`, `lib/deck-tree.test.ts`; simplify `lib/listed-decks.ts`, `components/vocabulary-set-list.tsx`, `create-deck-dialog.tsx` (no parent field), `deck-action-dialog.tsx` (no add-child, no move), `vocabulary-set-dialog.tsx` (no daily limit field), `deck-picker.tsx`, `duplicate-warning.tsx` (`setName`).

Tests to update: `vocabulary-set-service.test.ts`, `vocabulary-item-service.test.ts`, `vocabulary-import-service.test.ts` (add `A::B` -> `A - B`, existing name reused), `deck-generator-service.test.ts`, `review-service.test.ts` (drop subtree cases), `import-anki.test.ts`.

## Validation
`rg -n "parentId|listSetTree|listDescendantIds|SET_MAX_DEPTH|totals\b" src` returns nothing; `pnpm typecheck && pnpm lint && pnpm test && pnpm build`; manual smoke against migrated DB: list decks, create, rename, delete, import a file with `A::B`.

## Risks
- Generator response shape change breaks the dialog: covered by typecheck and `e2e/vocabulary-generate.spec.ts` (update in phase 9).
- Callers missed: the `rg` check above is the gate.

## Rollback
Revert commits; DB needs the phase 1 restore if rolled back past V8.
