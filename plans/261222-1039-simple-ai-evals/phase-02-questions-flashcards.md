---
phase: 2
title: "Questions and flashcards"
status: completed
priority: P1
effort: ""
dependencies: [1]
---

# Phase 2: Questions and flashcards

## Goal

Catch wrong answer keys and wrong card meanings, using the app's real prompts.

## Files

- Create: `src/server/lib/ai-overrides.ts` (optional model, instructions and `wrapModel`, plus the
  `resolveModel` helper that now lives in `generate.ts`)
- Create: `evals/lib/cases.ts` (the generic JSON case loader, taken from `passage-case.ts`)
- Create: `evals/artifact/artifact.eval.ts`, `evals/artifact/cases/{questions,flashcards}/*.json`
- Modify: `src/server/modules/artifact/artifact-generator.ts`,
  `src/server/modules/passage/ingestion/generate.ts`, `evals/lib/passage-case.ts`, `evals/lib/judge.ts`,
  `evals/passage/passage.eval.ts`

## Steps

1. Move the override helper to the shared file and use it in passage generation.
2. Export `generateQuestions` and `generateFlashcards` with optional overrides. They already need no
   database. `generateAndStoreArtifact` keeps its behaviour.
3. Draft 5 question cases (covering all three formats) and 5 flashcard cases. The user reviews them.
4. Code checks for questions: requested count reached, distinct options, `sourceText` found in the
   passage. The count matters because normalization silently drops malformed questions.
5. Code checks for flashcards: requested count reached, front found in the passage for words and phrases
   (allowing inflected forms), example present only when requested.
6. Question judge: answers each question from the passage without seeing the key, and says whether more
   than one option is defensible. Code compares its answer with the key.
7. Flashcard judge: is each back correct for the word as used in this passage?
8. Make `EVAL_CASE` skip suites without that case. Today a suite with no match throws, which would break
   a run with several suites.

## Verification

- Typecheck, lint, and the artifact and passage tests pass.
- A unit test for the key comparison: a deliberately wrong key fails.
- Both suites run, and every failure shows the question and the reason.
