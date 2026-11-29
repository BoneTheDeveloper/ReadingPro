# Thiết kế lại trang Từ vựng: phần DB và API cần làm sau

> Đã thực hiện ngày 29/11/2026 theo plan `plans/261129-2217-vocabulary-redesign/`. Khác với ghi chú bên dưới: cài đặt học dùng chung cho mọi bộ (cột trên `User`), không theo từng bộ. DB thay đổi trong migration V8. Nội dung dưới đây giữ nguyên để tra lại.

Ngày: 29/11/2026. Thiết kế: canvas "ReadingPro – Vocabulary redesign" (https://claude.ai/artifact/Be6pVFr29BU3guwaapwvHy), gồm 4 màn: Từ vựng (danh sách bộ), Học, Thống kê, Duyệt.

Báo cáo này liệt kê những gì giao diện mới cần mà DB và API hiện tại chưa có. Chưa có thay đổi nào trong code; mọi việc dưới đây để làm sau khi chốt UI.

## 1. Bỏ bộ con

Quyết định: bộ từ chỉ còn một cấp. Thiết kế đã bỏ cây bộ, nút thu gọn, ô "Nằm trong bộ" khi tạo bộ, "Gồm cả bộ con" khi xuất, "Áp dụng cho cả bộ con" trong Cài đặt, và tên dạng `Cha::Con`.

Hiện trạng: migration `V6__nested_decks_and_duplicate_words.sql` thêm cột `VocabularySet.parentId`, unique index `("userId", "parentId", "name") NULLS NOT DISTINCT`, và ràng buộc `VocabularySet_default_is_root`.

Việc cần làm:

- Migration mới (V8):
  - Đổi tên các bộ đang lồng thành tên phẳng, duy nhất theo người dùng.
  - Bỏ `parentId`, khoá ngoại, index `VocabularySet_parentId_idx` và ràng buộc `default_is_root`.
  - Thay unique index bằng `("userId", "name")`.
  - Mỗi từ đã nằm ở đúng một bộ (`vocabularySetId`), nên làm phẳng không làm mất từ nào.
- Backup DB trước khi chạy. Trên máy này chạy bằng flyway cài sẵn trên máy, không qua `pnpm db:*` (xem memory "Local DB without Docker access").
- Code đang phụ thuộc bộ lồng nhau, cần sửa theo:
  - Server: `sets/vocabulary-set-repository.ts` (`listSetTree`, path), `sets/vocabulary-set-service.ts`, `items/vocabulary-import-service.ts` (tạo bộ từ đường dẫn `::`), `generate/deck-generator-service.ts`. Riêng `review/review-service.ts` hiện học bộ cha kèm các bộ con, cần đổi thành chỉ học đúng một bộ.
  - Shared: `src/shared/vocabulary/set-schema.ts`.
  - Client: `lib/deck-tree.ts`, `lib/listed-decks.ts`, `components/vocabulary-set-list.tsx`, `create-deck-dialog.tsx`, `deck-action-dialog.tsx` (bỏ "Thêm bộ con", "Di chuyển"), `src/client/lib/api/error-message.ts`.
  - Test: `deck-tree.test.ts`, `vocabulary-set-service.test.ts`, `vocabulary-item-service.test.ts`, `review-service.test.ts`, `e2e/vocabulary-decks.spec.ts`.

## 2. Thao tác trên thẻ (màn Duyệt, khung sửa)

Theo menu Cards của Anki Browse (docs.ankiweb.net/browsing.html). Hiện API chỉ cho sửa `term`, `translation`, `partofSpeech`; các cột lịch ôn chỉ bộ xếp lịch FSRS được ghi.

| Thao tác | DB | API gợi ý |
|---|---|---|
| Đổi bộ | Không cần cột mới, chỉ ghi `vocabularySetId` | `PATCH /vocabulary/:id` nhận thêm `vocabularySetId` (kiểm tra bộ thuộc người dùng) |
| Đặt ngày ôn | Ghi `dueAt`. Thẻ mới thì đổi sang `REVIEW`; cần chọn cách đặt `stability` và `scheduledDays` sao cho FSRS vẫn chạy đúng | `POST /vocabulary/:id/due` `{ days }` |
| Đặt lại thành thẻ mới | Đưa các cột lịch ôn về mặc định; giữ `ReviewLog` như Anki | `POST /vocabulary/:id/reset`; có thể dùng `forget` của ts-fsrs |
| Tạm hoãn | Cột mới `"suspended" BOOLEAN NOT NULL DEFAULT false`. Không thêm vào enum trạng thái, vì thẻ tạm hoãn vẫn giữ trạng thái học | `POST /vocabulary/:id/suspend` `{ suspended }` |

Khi có cột `suspended`, cần loại thẻ tạm hoãn khỏi:

- `review/review-repository.ts`: `listDueCards`, `listNewCardsInSet`.
- `sets/vocabulary-set-repository.ts`: số Mới / Đang học / Đến hạn của từng bộ.
- `countVocabularyItemsByStatus` (trang Thống kê), hoặc đếm thẻ tạm hoãn thành một nhóm riêng.

"Thông tin thẻ" chỉ đọc các cột có sẵn, không cần DB mới.

## 3. Cài đặt của từng bộ

Theo Deck Options của Anki (docs.ankiweb.net/deck-options.html). Hiện chỉ có `User.desiredRetention` (mặc định 0.9) và `User.fsrsParams` cho cả người dùng.

Giá trị mặc định của thẻ mới mỗi ngày (20) và thẻ ôn tối đa mỗi ngày (200) lấy theo hiểu biết về Anki, trang tài liệu không ghi.

| Mục trong thiết kế | Mặc định | Ghi chú |
|---|---|---|
| Thẻ mới mỗi ngày | 20 | Hiện giới hạn thẻ mới đang tính ở `review-service.ts` |
| Thẻ ôn tối đa mỗi ngày | 200 | Chưa có giới hạn này |
| Các bước học | `1m 10m` | Truyền vào `learning_steps` của ts-fsrs |
| Thứ tự thẻ mới | Theo thứ tự lưu | Hiện sắp theo `createdAt` |
| Các bước học lại | `10m` | `relearning_steps` của ts-fsrs |
| Thẻ mới và thẻ ôn | Xen kẽ | Thứ tự trong phiên học |
| Mức nhớ mong muốn | 90% | Đang lưu theo người dùng, chuyển sang theo bộ |
| Khoảng cách ôn tối đa | 36500 ngày | `maximum_interval` của ts-fsrs |

Đề xuất lưu: thêm cột `"options" JSONB` vào `VocabularySet` (hoặc một bảng riêng), validate bằng zod ở `set-schema.ts`. Bộ chưa đặt gì thì dùng mặc định. `createScheduler` trong `fsrs-scheduler.ts` cần nhận cài đặt của bộ thay vì của người dùng.

## 4. Xuất bộ và Nhập bộ

Không cần DB mới.

- Xuất bộ: hiện `lib/export-anki.ts` xuất các từ đang lọc. Cần đổi thành xuất một bộ (hoặc tất cả bộ), đặt tên file theo bộ, và bỏ chữ "Anki" ở các chỗ người dùng nhìn thấy.
- Nhập bộ: thêm bước xem trước danh sách bộ trong file (Tạo mới / Đã có). Sau khi bỏ bộ con, cần quyết định cách xử lý tên `Cha::Con` trong file nhập từ Anki (xem câu hỏi bên dưới).

## 5. Phần chỉ là giao diện

Màn Duyệt (lọc một mục mỗi lần, tìm theo từ và nghĩa, sắp xếp theo cột), popup Thêm từ, Tạo bộ, Đổi tên, Xoá bộ và trang Thống kê riêng đều dùng được API hiện có, hoặc chỉ cần thêm truy vấn đọc.

## Câu hỏi còn mở

1. Khi làm phẳng bộ đang lồng, đặt tên thế nào: `IELTS Reading`, `IELTS - Reading`, hay để người dùng tự đổi tên sau?
2. Khi nhập file Anki có tên `Cha::Con`, nên đổi thành tên phẳng (như câu 1), hay gộp mọi từ vào bộ cha?
3. Cài đặt bộ: mỗi bộ có cài đặt riêng, hay dùng preset chung như Anki?
4. Đặt ngày ôn cho thẻ mới: chuyển thành thẻ ôn như Anki, hay chỉ cho đặt với thẻ đã học?
