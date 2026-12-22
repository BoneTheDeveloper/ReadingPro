---
title: "Simple AI evals for every AI feature"
description: "Fix the passage judge, finish cost tracking, and add small case sets for questions, flashcards, quiz, translation and chat on the existing Evalite setup."
status: in-progress
priority: P2
effort: ""
branch: bone/feat/ai-observability
tags: [evals, ai]
blockedBy: []
blocks: []
created: 2026-12-22
---

# Simple AI evals for every AI feature

## Outcome

After changing a prompt or model, one command shows whether quality, cost and time got better or
worse for that AI feature, and any failure can be opened to see its prompt, output and reason.

## Constraints

- Keep Evalite pinned at `1.0.0-beta.16`. It was archived on 2026-11-09 and gets no fixes, so cases,
  checks and judges stay in files that do not import it. If an upgrade breaks it, move the harness to
  Vitest, which the repo already uses (an earlier version is in git at `ee56405`).
- Cases are hand-written and reviewed by the user. No user data.
- Evals need no database and never run in `pnpm test`.
- App behaviour stays the same. Generators only gain optional overrides and database-free functions.

## Non-goals

- A custom runner or UI, Langfuse, scoring of production traffic, a CI gate.
- Multi-turn chat cases, a labelled judge-validation set.
- Changing any production prompt or model. That comes after the evals show a reason.

## Phases

| # | Phase | Status | Depends on |
|---|---|---|---|
| 1 | [Passage judge rule, cost and repeats](phase-01-passage-judge-cost-repeats.md) | completed | - |
| 2 | [Questions and flashcards](phase-02-questions-flashcards.md) | completed | 1 |
| 3 | [Vocabulary quiz and translation](phase-03-quiz-translation.md) | completed | 2 |
| 4 | [Study chat and docs](phase-04-chat-docs.md) | completed | 2 |

## Acceptance criteria

- [x] Case counts: passage 10, questions 5, flashcards 5, quiz 5, translation 15 words, chat 5.
- [x] `pnpm eval` runs every suite; one suite or one case can be run alone.
- [x] Each suite shows model, time and cost per case, and accepts variants.
- [x] Repeats are off by default and can be set to 3 for comparing setups.
- [ ] The user has read the judge's verdicts on the 10 passage cases and agrees with them.
- [x] `pnpm typecheck`, `pnpm lint` and `pnpm test` pass.

## Main risk

The judge can be wrong. The answer-key judges therefore solve each question without seeing the key,
and code compares the two answers. For the other judges the user reads the reasons before trusting them.

## Still open (2026-12-22)

- The user has not yet reviewed the drafted cases or the judge verdicts, so the plan stays in progress.
- Fixed with the user's approval: question generation now holds the model to the chosen formats and
  count through the output schema (15 of 15 runs returned the requested count).
- Found by the evals, not fixed: some True / False / Not Given keys are wrong (4 of 15 runs failed
  `answer_correctness`).

## Verification (2026-12-22)

Typecheck, lint, build and all 278 tests passed (tests on a temporary Postgres 17 with the project's
migrations and dictionary). A chat message sent through the running API streamed and saved both turns.
