# Phase 9: E2E, docs, final gates

## E2E (`e2e/`, Playwright, seeded accounts from `test-accounts.ts`)
- Update `vocabulary-decks.spec.ts`: create, rename, delete, flat import of `A::B` shows "A - B" as Tạo mới, export filename.
- Update `vocabulary-generate.spec.ts`: groups become flat decks.
- New `vocabulary-study.spec.ts`: rate, undo, bury, suspend; reload confirms server state; settings change of new-per-day changes the queue.
- New `vocabulary-browse.spec.ts`: filter, search, change deck, set due on NEW card -> status Ôn định kỳ, reset, grade.
- New `vocabulary-stats.spec.ts`: page renders counts after a rating.
- `dictionary-lookup.spec.ts` must still pass.

## Docs
- `docs/Requirements/epic-05-memorization-review.md`: flat decks, global settings (level -> desiredRetention), suspend/bury/reset/set due/undo, stats.
- `docs/Requirements/epic-04-vocabulary-capture.md` US-11b: deck flattening on import, export per deck/all.
- `README.md` only if its feature table wording becomes wrong.

## Validation
`pnpm typecheck && pnpm lint && pnpm test && pnpm build && pnpm test:e2e`; compare against plan.md acceptance criteria.

## Rollback
Docs/test-only; revert.
