# Phase 3: Quiz UI, e2e, docs

## UI (`src/client/features/vocabulary/`)
- Entry: "Ôn tập bằng AI" in the deck list header menu and in each deck's action menu. Free sees it with a lock and "Chỉ có ở gói Pro" linking to pricing.
- `review-quiz-dialog.tsx` (or route `vocabulary/quiz` if the dialog gets crowded): step 1 setup (filter, size, remaining quota); step 2 one question at a time, instant right/wrong with the Vietnamese explanation; step 3 results listing missed words, each ticked "đưa vào ôn lại" (untick = "tôi biết từ này"), button "Áp dụng".
- Loading with cancel (AbortSignal) like the old dialog; errors through `errorText`.
- `api/quiz-mutations.ts`: `useCreateQuizMutation`, `useApplyQuizMutation` (invalidate deck counts and status queries).

## E2E (`e2e/vocabulary-quiz.spec.ts`)
Stub the AI route the way the old generator spec did. Pro: create quiz, answer one wrong, apply, the word shows as relearning and in today's study count. Free: entry is locked. Too few words shows the message.

## Docs
`docs/Requirements/epic-05-memorization-review.md`: replace the AI generator story and the `set_generate` line with the quiz story, filters, limits and the relearning rule.
