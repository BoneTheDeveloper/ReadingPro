---
phase: 3
title: "Vocabulary quiz and translation"
status: completed
priority: P2
effort: ""
dependencies: [2]
---

# Phase 3: Vocabulary quiz and translation

## Goal

Check that quiz answers are right and that word lookups return the right meaning, base form and part of speech.

## Files

- Create: `evals/quiz/quiz.eval.ts`, `evals/quiz/cases/*.json`
- Create: `evals/translate/translate.eval.ts`, `evals/translate/cases/*.json` (15 small files)
- Modify: `src/server/modules/vocabulary/quiz/quiz-generator.ts`,
  `src/server/modules/translate/translate-service.ts`

## Steps

1. Split a database-free `generateQuizQuestions(words, ...)` out of `generateAndStoreQuiz`. The minimum
   question rule, storage and errors stay the same.
2. Add optional overrides to `translateWord`.
3. Draft 5 quiz word lists (meaning, cloze and usage; with and without a context sentence) and 15
   translation words, including words whose meaning depends on the sentence. The user reviews them.
4. Quiz checks: one question per word; a cloze answer is the term or an inflected form.
5. Reuse the phase 2 solve-without-the-key judge. Sort the options before sending them, because the app
   shuffles them randomly and that would defeat the judge cache.
6. Translation checks: meaning matches one of the accepted answers, lemma and part of speech match.
   No judge.

## Verification

- Typecheck, lint, and the quiz and translate tests pass.
- Both suites run. For each translation failure, decide whether the model is wrong or the accepted list is
  too narrow, and widen the list only for answers the user accepts.
