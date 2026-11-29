# Phase 7: Study screen (Study.dc.html)

## Requirements
Route `/review?setId=` (existing `routes/review.tsx`, `components/review-page.tsx`). Header: breadcrumb Từ vựng > deck name, counters n/l/d with the current bucket underlined. Toolbar: Sửa, Để mai (bury), Hoàn tác (disabled when stack empty), menu: Tạm hoãn, Đặt lại… (dialog with two checkboxes, defaults restore=on, counts=off), Đặt ngày ôn (Hôm nay / Ngày mai / Sau 3 ngày / Sau 1 tuần with dates; Hôm nay is a no-op on studied cards as in the design), Xoá (confirm). Card: term, POS, translation after reveal, cloze-highlighted example (`lib/cloze.ts`), source line (passage link kept). Rating bar Lại/Khó/Tốt/Dễ with intervals (`nextDue`, `format-interval.ts`), shortcuts Space, 1-4 (`review-shortcuts.ts`) and Esc for edit. Inline edit "Sửa thẻ" (Từ, Loại từ, Nghĩa, Câu ví dụ) -> `PATCH`, "Lưu & học tiếp". Done screen: totals Thẻ đã ôn / Nhớ / Quên, Từ cần chú ý, tomorrow's due count (assumption: computed client-side from the deck's `items[].dueAt` falling before the end of tomorrow, local day; no new API), links Về danh sách bộ / Xem thống kê. Auto-speak when the card appears if settings `autoSpeak`.

## Undo on the client
History stack entries `{ undoId, card, queueIndex, counters, tally }`. Undo: `POST /review/sessions/:id/undo { undoId }`; on success put the returned card back at `queueIndex`, restore counters and tally; on `review.undo_conflict`/`undo_stale` drop the entry, toast the error message, refetch the queue. Disable the button while a request is in flight (one undo at a time).

## Files
Edit `review-page.tsx`, `review-card.tsx`, `review-progress.tsx`, `review-summary.tsx`, `api/review-mutations.ts`, `lib/session-tally.ts`. New `components/card-actions-menu.tsx` and `components/reset-card-dialog.tsx` (both reused by Browse in phase 8), `api/card-action-mutations.ts`.

## Validation
Unit: history stack reducer (`lib/study-history.ts` + test). `pnpm typecheck && pnpm lint && pnpm test && pnpm build`; manual: rate, undo, re-rate, bury then reload (card gone until tomorrow), suspend then reload.

## Risks
Queue drift after undo of a learning card that re-entered the queue: client removes any later copy of the same card id before reinserting. Rollback: revert.
