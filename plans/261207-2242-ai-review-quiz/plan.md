---
title: "AI review quiz replaces the AI deck generator"
description: "Remove the Pro 'Tạo bộ từ bằng AI' generator and add a Pro AI quiz over learned words; missed words go back to relearning."
status: completed
priority: P2
effort: 3d
branch: bone/feat/ai-review-quiz
tags: [feature, ai, backend, frontend]
created: 2026-12-07
---

# AI review quiz

Brainstorm: `plans/reports/brainstorm-261207-2231-ai-vocabulary-review-quiz.md`

## Decisions (2026-12-07)

- The AI deck generator is deleted entirely: it adds less value than a review quiz. Examples it already saved stay on the items.
- A word the user missed and confirms on the results screen is graded **Again** through the existing scheduler (`gradeCardForUser`), so a REVIEW card becomes RELEARNING with one more lapse. Correct answers are not graded.
- Quota key `review_quiz` replaces `set_generate` (Free 0, Pro 30/month). Old `set_generate` counters are left in `UsageCounter` and ignored, so every Pro user starts the new feature at 0. No migration.
- No quiz table. The quiz (with answers) is returned to the client, which checks answers; the server only grades the words the user confirms. A learner who peeks only cheats themselves, and this avoids a migration.

## Contract

- **Outcome:** A Pro user opens "Ôn tập bằng AI" from the deck list or a deck, picks a filter and 5/10/20 questions, takes a mixed quiz (meaning, cloze, usage), sees results, and sends the missed words to relearning. Plan page, usage meter and pricing show "Ôn tập bằng AI" instead of "Tạo bộ từ bằng AI".
- **Constraints:** `generateObject` + `openai/gpt-4o-mini` like `artifact-generator.ts`; quota spent before the model call; server picks the words; model never changes a term or meaning; gates green: `typecheck`, `lint`, `test`, `build`, `knip`, `test:e2e`.
- **Non-goals:** generating new words, free-text answers graded by AI, quiz history, pronunciation questions, FSRS parameter changes.
- **Acceptance criteria:**
  1. Free gets `plan.pro_required`; each quiz costs one `review_quiz` unit.
  2. Only cards matching the filter (never NEW, never suspended) appear; fewer than 4 → `vocabulary.too_few_words`.
  3. Every question maps to one selected word, has 4 options and exactly one correct index; options shuffled server side.
  4. Applying results grades each confirmed REVIEW card Again once; a card already graded today, or not in REVIEW, is skipped and reported.
  5. No reference to `set_generate`, `deck-generator`, `GenerateDeckDialog` remains; `knip` clean.

## Phases

| # | Phase | Effort | Status |
|---|---|---|---|
| 1 | [Remove the deck generator](phase-01-remove-deck-generator.md) | 0.5d | completed |
| 2 | [Quiz server: selection, prompt, apply](phase-02-quiz-server.md) | 1.25d | completed |
| 3 | [Quiz UI, e2e and docs](phase-03-quiz-ui-e2e-docs.md) | 1.25d | completed |

Test accounts: `e2e/account.md`.
