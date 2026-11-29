# Phase 8: Browse and Stats screens

## Routes
`src/client/routes.ts`: add `route("vocabulary/stats", "routes/vocabulary-stats.tsx")` and `route("vocabulary/browse", "routes/vocabulary-browse.tsx")` inside the dashboard layout, with loaders using `ensureQueryData` like `routes/vocabulary.tsx`.

## Browse (Browse.dc.html)
- Sidebar, one filter at a time: Tất cả từ; Hôm nay (Đến hạn, Quá hạn, Mới thêm, Đã học - local day); Trạng thái (4 statuses); Bộ (flat decks). Counts per item.
- Search on term and translation; table columns Từ / Nghĩa / Đến hạn sortable; suspended rows italic amber with the banner "Thẻ đang tạm hoãn, sẽ không xuất hiện khi học."
- Detail pane: form Từ, Nghĩa, Loại từ, Bộ, Câu ví dụ, Lưu/Huỷ (dirty-tracked); toolbar Lịch ôn (Đặt ngày ôn options), Đánh giá (4 grades with intervals as in the design: new `GET /vocabulary/:id/preview` returns `nextDue` via `previewNextDue`, fetched when the menu opens; picking calls `POST /vocabulary/:id/grade`), Đặt lại (shared reset dialog), Tạm hoãn/Bỏ tạm hoãn, Tra cứu (opens the existing in-app dictionary lookup popover from the word-lookup feature instead of an external site; decision 4), Xoá with confirm. "Thông tin thẻ" (saved, last review, reps, lapses, source) from item fields.
- Pure filter/sort in `lib/browse-filters.ts` (+ test) replacing `lib/filter-items.ts`.

## Stats (Stats.dc.html)
Tiles Hôm nay (Thẻ đã học, Thời gian học via `format-duration.ts`, Nhớ đúng, Từ mới thêm); two bar charts Từ đã thêm / Lượt ôn with period toggles 1 tháng / 3 tháng / 1 năm (each refetches with its own param); year calendar Monday-first with 5-level legend and year arrows bounded by `firstYear` and current year; Số thẻ breakdown incl. Tạm hoãn. Plain divs/CSS like the design; no chart library.

## Files
New: `routes/vocabulary-stats.tsx`, `routes/vocabulary-browse.tsx`, `components/browse-page.tsx`, `components/browse-detail.tsx`, `components/stats-page.tsx`, `components/stats-bar-chart.tsx`, `components/study-calendar.tsx`, `lib/browse-filters.ts`. Edit `routes.ts`, `api/queries.ts`, `index.ts`, `card-action-service.ts` + item routes (preview endpoint). Delete `vocabulary-list.tsx`, `vocabulary-set-dialog.tsx`, `lib/filter-items.ts(+test)` if unused.

## Validation
Unit tests for filters and calendar grid; `pnpm typecheck && pnpm lint && pnpm test && pnpm build`; manual check of every action and that counts match the deck list.

## Risks / rollback
Large item lists rendered client-side: acceptable at current scale (import max 2000 rows); revisit if slow. Revert commits.
