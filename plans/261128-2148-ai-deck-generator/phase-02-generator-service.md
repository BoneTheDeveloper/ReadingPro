---
phase: 2
title: "Phase 2: Generator service"
status: completed
priority: P2
effort: "8h"
dependencies: [1]
---

# Phase 2: Generator service

## Files

- Create `src/server/modules/vocabulary/generate/deck-generator-prompts.ts` (+ test)
- Create `src/server/modules/vocabulary/generate/deck-generator-service.ts` (+ test)
- Modify `src/server/modules/vocabulary/sets/vocabulary-set-routes.ts`
- Modify `src/shared/api-error.ts` (`ai.generation_failed`, `vocabulary_set.too_few_words`)
- Modify `src/server/modules/vocabulary/sets/vocabulary-set-service.ts` (remove the old `generateVocabularySetForUser`)
- Modify `src/server/modules/vocabulary/sets/vocabulary-set-repository.ts` (find-or-create a child deck, reused from Anki plan phase 8)

## Steps

1. **Prompt** (`deck-generator-prompts.ts`), following `artifact-prompts.ts`:
   - Input: `[{ id, term, translation, partofSpeech, hasSentence }]`, and the parent name.
   - Output schema (all fields required): `groups[{ name (≤40 chars, Vietnamese or English topic), items[{ id, partofSpeech, example, exampleVi }] }]`.
     `example`/`exampleVi` are empty strings when `hasSentence` is true.
   - Rules: 1–5 groups, 3+ words per group unless fewer than 6 words in total, every id
     exactly once, each example ≤ 20 words of plain, everyday English and containing the term.
   - `normalizeGroups(output, selection)`: drop unknown or repeated ids, add missing ids to
     "Khác", blank examples that don't contain the term (whole word, same suffix rule
     as `cloze.ts`), keep the existing `partofSpeech` unless it was `OTHER`, dedupe
     group names, and trim to the 60-character deck name limit.
2. **Preview** `POST /api/vocabulary-set/generate/preview`:
   - Source = `sourceSetId` (must be the caller's) or the default deck; pick due
     words, then new words, up to `size` (the current selection logic, kept).
   - Fewer than 2 words gives `vocabulary_set.too_few_words` (new error code, 422).
   - Call `consumeQuota(user.id, "set_generate")` first, as today, so Free users
     never reach the model. Then call `generateObject` with a timeout of `30_000 + 1_500 × size`.
   - A model error or timeout throws the new `ai.generation_failed` (502), added to
     `src/shared/api-error.ts`. The unit stays used, the same as the current behaviour.
3. **Confirm** `POST /api/vocabulary-set/generate`. In one transaction:
   find or create the parent at the root, then each `Parent::Group`; check the caller
   owns every id; move the items; for each item, set `partofSpeech`, and set the
   example only where `contextSentence IS NULL`, marking `contextGenerated = true`.
   Returns the parent `VocabularySet` with its tree `totals`.
4. Remove the old one-step generate path and its test. Knip must stay clean.

## Tests

- Prompts: normalization handles unknown ids, missing ids, duplicate ids, examples
  without the term, and long group names.
- Service (mock `generateObject` with `vi.mock("ai")`; no existing test does this yet):
  Free is rejected before the model call; a model failure maps to `ai.generation_failed`; confirm keeps an
  existing sentence; confirm rejects another user's item id; group decks nest under the parent.

## Validation

`pnpm test src/server/modules/vocabulary`, `pnpm typecheck`.
