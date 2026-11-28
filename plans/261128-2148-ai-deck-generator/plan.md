---
title: "AI deck generator: themed subdecks and filled-in examples"
description: "Turn the Pro 'Tự động' set generator from a word mover into an AI step that groups words by topic and writes missing examples."
status: completed
priority: P2
effort: 2.5d
branch: bone/feat/ai-deck-generator
tags: [feature, ai, backend, frontend]
blockedBy: [261128-2119-anki-style-decks-and-review]
blocks: []
created: 2026-11-28
---

# AI deck generator

## Overview

Today `generateVocabularySetForUser` (`src/server/modules/vocabulary/sets/vocabulary-set-service.ts:118`)
moves the first N due words, then new words, from the default deck into a new set.
No AI is involved, so the Pro feature adds nothing a user cannot do by hand.

This plan makes "Tự động" do two things in one run:

1. **Group by topic.** The model sorts the chosen words into 1–5 themed
   subdecks under a parent deck the user names (`IELTS::Travel`, `IELTS::Work`).
2. **Fill gaps.** For each word with no context sentence it writes one short,
   plain everyday example with a Vietnamese translation, and it
   resolves a part of speech of `OTHER`. Words that already have a sentence
   (met while reading) keep it.

The user sees a preview and confirms before anything is saved.

## Contract

- **Outcome:** A Pro user picks a source deck, a size and a parent name. A preview shows the proposed subdecks, words and examples. On confirm,
  the subdecks are created, the words move into them, and missing examples and
  parts of speech are saved. The new examples feed the cloze front in the review screen.
- **Constraints:** Builds on the deck tree (V6) from the Anki plan. Uses the
  existing `generateObject` + `openai/gpt-4o-mini` pattern from
  `artifact-generator.ts` and the existing `set_generate` quota (Pro 30/month,
  Free 0). The model never invents words, deletes words or changes a term or
  translation. All gates stay green (`typecheck`, `lint`, `test`, `build`, `knip`).
- **Non-goals:** Collocations, word families and synonyms; regenerating examples
  for hard (high-lapse) words; generating new vocabulary; running in the
  background workflow; editing individual examples inside the preview.
- **Acceptance criteria:**
  1. The preview returns 1–5 groups. Every selected word appears in exactly one
     group, and no ids outside the selection appear.
  2. Words without a `contextSentence` get one that contains the term, with a
     Vietnamese translation. Words that already have a sentence are unchanged.
  3. Confirm creates `Parent::Group` subdecks (the parent is created if it is missing),
     moves the words, and saves the examples in one transaction.
  4. Free users get `plan.pro_required`. Each preview uses one `set_generate` unit,
     counted before the AI call as the existing `consumeQuota` does.
  5. The review card shows the generated example and its translation on the back,
     and a cloze front from it (Anki plan phase 6).

## Phases

| # | Phase | Effort | Depends on | Status |
|---|---|---|---|---|
| 1 | [Schema and contracts](phase-01-schema-and-contracts.md) | 3h | Anki plan 1–3 | completed |
| 2 | [Generator service](phase-02-generator-service.md) | 8h | 1 | completed |
| 3 | [Generate dialog with preview](phase-03-generate-dialog.md) | 6h | 2, Anki plan 4 | completed |
| 4 | [Docs and verify](phase-04-docs-and-verify.md) | 2h | 3 | completed |

## Risks

- **The model returns ids that weren't sent, or drops some.** The server
  normalizes: it drops unknown ids, puts missing ids into an "Khác" group, and
  rejects examples that do not contain the term.
- **Latency.** At 50 words a synchronous call takes 30–60 s. Use a timeout of
  `30s + 1.5s × size`, show progress in the dialog, and keep the 50 cap.
- **The preview goes stale before confirm.** Confirm re-checks ownership and that
  `contextSentence` is still empty before writing an example.

## Validation Log

### Session 1 — 2026-11-28

**Verification Results**
- Claims checked: 22
- Verified: 18 | Failed: 4 | Unverified: 0
- Tier: Standard
- Failures, all fixed:
  - There is no read-only quota check (`subscription-service.ts` exports only `consumeQuota`). The plan now counts quota before the call, as the existing code does.
  - `ai.generation_failed` did not exist in `src/shared/api-error.ts`. Phase 2 now adds it there.
  - Artifact tests do not mock `generateObject` (only prompt tests exist). Phase 2 now sets that mock up itself.
  - There is no user CEFR level (`cefrLevel` exists only on `Passage`). Level has been removed, per the user.

**Questions and answers**
1. Quota: the user asked why quota came up. The generator is already a metered Pro feature (`set_generate`, 30/month), and each run costs an AI call. Decision: keep the existing rule unchanged. One unit is counted before the call, and none is refunded on failure.
2. Example level: none. Examples are written in plain, everyday English.
3. Source: only the chosen source deck.

### Whole-Plan Consistency Sweep
- Level, read-only check, "no quota on failure" and the artifact-mock wording are gone from all files.
- No unresolved contradictions.
