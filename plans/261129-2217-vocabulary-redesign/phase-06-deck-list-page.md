# Phase 6: Deck list page and dialogs (Main.dc.html)

## Requirements
Route `/vocabulary` (existing `src/client/routes/vocabulary.tsx`). Header tabs Từ vựng / Thống kê / Duyệt (links to `/vocabulary`, `/vocabulary/stats`, `/vocabulary/browse`), "Thêm" menu, global "Cài đặt" button (decision 2), deck table (Bộ từ | Mới | Đang học | Đến hạn from `set.today`), row actions Học (link `/review?setId=`), menu Đổi tên / Xuất bộ / Xoá (no Cài đặt per deck; no Xoá for default deck). Dialogs with the design's Vietnamese strings:
- Thêm từ: Từ, Nghĩa, Loại từ, Bộ, Câu ví dụ (optional) - reuse `vocabulary-form-dialog.tsx` incl. duplicate warning and dictionary lookup that it already wires; `contextSentence` now sent.
- Tạo bộ (name only), Đổi tên (taken-name error "Đã có bộ cùng tên." - drop "ở cấp này"), Xoá bộ (word count from `itemCount`).
- Cài đặt: fields of phase 3, level cards Nhẹ/Vừa/Kỹ with hints, "Khôi phục mặc định" fills `STUDY_SETTINGS_DEFAULT`.
- Xuất bộ: select Bộ or "Tất cả bộ", list of decks with counts, filename preview, download (A12). Extend `lib/export-anki.ts` (rename to `lib/export-decks.ts`) to take deck name per item.
- Nhập bộ: file picker, table Bộ trong file / Số từ / Tạo mới|Đã có, fallback deck for rows without deck, duplicates "Bỏ qua" / "Vẫn thêm bản trùng", button "Nhập N từ". Preview helper `lib/import-preview.ts` (+ test) using `flattenDeckPath` and `TermSchema`/`TranslationSchema` normalizers.
- Existing features placed: "Thêm" menu holds Thêm từ, Tạo bộ, Tạo bộ bằng AI (existing `generate-deck-dialog.tsx`, Pro gate unchanged), Nhập bộ. Toasts as in the design.

## Files
- Edit: `components/vocabulary-page.tsx` (rewrite to deck list), `vocabulary-set-list.tsx`, `create-deck-dialog.tsx`, `deck-action-dialog.tsx`, `import-dialog.tsx`, `vocabulary-form-dialog.tsx`, `api/queries.ts`, `api/set-mutations.ts`, `api/mutations.ts` (settings query/mutation), `lib/import-anki.ts` (deck names), `index.ts`.
- New: `components/study-settings-dialog.tsx`, `components/export-dialog.tsx`, `components/vocabulary-tabs.tsx` (header nav shared by 3 pages), `lib/import-preview.ts`.
- Delete: `vocabulary-set-dialog.tsx` and `vocabulary-list.tsx` only once phase 8 replaces the list (move list usage there); `lib/filter-items.ts` stays for Browse.

## Validation
Unit tests for import preview and export builder; `pnpm typecheck && pnpm lint && pnpm test && pnpm build`; manual pass of every dialog against the DB.

## Risks
UI regressions in features not in the design: checklist of decision 4 items verified manually. Rollback: revert commits.
