---
phase: 3
title: "Phase 3: Generate dialog with preview"
status: completed
priority: P2
effort: "6h"
dependencies: [2]
---

# Phase 3: Generate dialog with preview

## Files

- Create `src/client/features/vocabulary/components/generate-deck-dialog.tsx`
- Modify `src/client/features/vocabulary/api/set-mutations.ts` (preview + confirm mutations; replace `useGenerateVocabularySetMutation`)
- Modify `src/client/features/vocabulary/components/create-deck-dialog.tsx` (the "Tự động" toggle opens this dialog)
- Modify `src/client/features/vocabulary/components/review-card.tsx` (show `contextTranslation` on the back)
- Modify `src/client/lib/api/error-message.ts` (new error codes)

## Steps

1. Form: parent name, source deck (deck picker, defaulting to the default deck) and size (5–50). The button reads "Tạo bằng AI" and shows the remaining quota.
2. While it runs: a spinner with "Đang nhóm từ và viết ví dụ…", and a cancel button that aborts the request.
3. Preview: one collapsible section per group, listing term, translation and example.
   Generated examples carry an "AI" badge and their Vietnamese line. Buttons: "Lưu bộ" and "Tạo lại", which uses another quota unit and says so.
4. On save, invalidate the set and item queries and close the dialog.
5. Review card back: under the sentence, show `contextTranslation` in muted text when present.

## Validation

`pnpm typecheck`, `pnpm lint`. Manual run on `pnpm dev` with a Pro test account:
generate 20 words from the default deck, check the groups and examples, save, open
the review for the parent and confirm the cloze fronts use the new sentences.
