# Phase 1: Remove the deck generator

## Files
- Delete: `src/server/modules/vocabulary/generate/` (service, prompts, tests), `src/client/features/vocabulary/components/generate-deck-dialog.tsx`, `src/client/features/vocabulary/lib/accept-preview.ts`, `e2e/vocabulary-generate.spec.ts`.
- Edit: `sets/vocabulary-set-routes.ts` (drop `/generate/preview` and `/generate`), `src/shared/vocabulary/set-schema.ts` (drop the generator schemas, keep `SET_NAME_MAX` etc.), `api/set-mutations.ts` (drop the two mutations), `create-deck-dialog.tsx` (drop the Pro checkbox and `auto` state).
- Edit: `src/shared/plan/plans.ts` and `subscription/lib/labels.ts`: rename `set_generate` → `review_quiz`, label "Ôn tập bằng AI".
- Keep: `applyGeneratedDetails` only if still used elsewhere; otherwise `knip` will flag it, remove it. Keep the `generated` example column (data stays).

## Validation
`pnpm typecheck && pnpm lint && pnpm test && pnpm knip`. Grep for `set_generate|deck-generator|GeneratedDeck` returns nothing.

## Risk
Pricing/plan copy that names the old feature: grep `src/client/routes/pricing.tsx` and marketing for "bộ từ".
