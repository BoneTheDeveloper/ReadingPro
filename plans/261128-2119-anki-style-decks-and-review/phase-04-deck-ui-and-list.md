---
phase: 4
title: "Phase 4: Deck tree UI, save forms, list fixes"
status: completed
priority: P1
effort: "8h"
dependencies: [2, 3]
---

# Phase 4: Deck tree UI, save forms, list fixes

## Overview

Replace the set card grid with an Anki-style deck list, add a deck picker and
duplicate warning to both save forms, fix the header, the add buttons, search
and pagination.

## Files

- Modify `src/client/features/vocabulary/components/{vocabulary-page,vocabulary-set-list,vocabulary-set-dialog,vocabulary-list,vocabulary-form-dialog}.tsx`
- Modify `src/client/features/vocabulary/api/{mutations,set-mutations,queries}.ts`
- Modify `src/client/features/dictionary/components/save-meaning-form.tsx`
- Create `src/client/features/vocabulary/components/deck-picker.tsx`
- Create `src/client/features/vocabulary/components/create-deck-dialog.tsx`
- Create `src/client/features/vocabulary/components/duplicate-warning.tsx`
- Create `src/client/features/vocabulary/lib/last-deck.ts` (localStorage read/write)

## Steps

1. **Deck list** (`vocabulary-set-list.tsx`): a table like Anki's deck screen.
   Rows indented by depth with a collapse chevron; columns Mới (blue),
   Đang học (red), Đến hạn (green) from `totals`; "Hôm nay đã học" dot; row
   actions: Ôn tập, Thêm bộ con, Đổi tên, Di chuyển, Xoá. Clicking the name opens
   the existing set dialog. The default deck row is hidden when it has no words
   and no subdecks (Anki behaviour); it still appears in the deck picker.
<!-- Updated: Validation Session 1 - hide empty default deck -->
2. **Create deck dialog**: one "Tạo bộ" button opens it, with name, parent
   (deck picker, optional) and, for Pro, a "Tự động" toggle with size. This
   replaces the toolbar inputs and the dashed "Bộ mới" tile.
3. **Delete confirmation**: shows "Xoá bộ X, N bộ con và M từ? Không thể hoàn tác."
   using `totals`. The default deck has no delete action.
4. **Deck picker**: a select listing `path` values. Used in the create-deck
   dialog (parent), the word form dialog, the reader save form and the move
   action. Default value comes from `last-deck.ts`, falling back to the default
   deck when the stored id no longer exists.
5. **Duplicate warning**: on `vocabulary.duplicate`, show the existing items
   ("Đã có: run – chạy trong IELTS::Unit 1") with "Vẫn lưu" (resend with
   `allowDuplicate: true`) and "Huỷ". Same component in both save forms.
6. **Header**: rename the button "Ôn tất cả"; badge shows `dueCount` with the new
   count in a tooltip ("12 đến hạn · 5 mới"); when both are 0 render a secondary
   button "Đã ôn xong hôm nay". Stat card "Đang ôn" becomes "Ôn định kỳ"; add a
   "Đến hạn hôm nay" card.
7. **"Thêm từ" button**: match the outline style of the other toolbar buttons
   with the primary colour reserved for "Ôn tất cả", so the toolbar has one primary
   action per screen.
8. **Search and pagination**: filter `items` by term or translation containing
   the normalized search text, then slice by `page` and `pageSize`; `total` and
   `totalPages` use the filtered length.

## Validation

- `pnpm typecheck`, `pnpm lint`.
- Manual on `pnpm dev`: build a 3-level tree, move a deck, delete with
  confirmation, save a duplicate from the reader and from the dialog, confirm the
  last deck is remembered after reload, search and page through 25+ words.
