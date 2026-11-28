# Research: cách lưu bộ từ và dựng phiên ôn tập (Anki, các app SaaS) đối chiếu với ReadingPro

Thời điểm nghiên cứu: 2026-11-28 21:00 (Asia/Bangkok)

## Kết luận nhanh

- **Mô hình dữ liệu của ReadingPro đã đúng hướng.** Cách "mỗi từ thuộc đúng một bộ, mỗi bộ có giới hạn số từ mới mỗi ngày, lịch ôn tính bằng FSRS" là cách Anki đang làm. Không cần đổi schema.
- **Phần yếu là giao diện ôn tập.** Thẻ ôn chỉ có chữ, không có thanh tiến độ, không có phím tắt, không phát âm, và màn kết thúc chỉ hiện một con số.
- **Nút "Xuất" chưa được nối vào đâu cả.** Trong `vocabulary-list.tsx` nút này không có `onClick`. Các app đọc–học từ như LingQ và Readlang đều coi xuất CSV hoặc Anki là tính năng chuẩn.
- **Header gần như ổn, chỉ cần sửa con số trên nút "Ôn tập".** Hiện badge đang cộng cả thẻ đến hạn lẫn thẻ mới thành một số, nên người dùng không biết số đó nghĩa là gì.

## Mục lục

1. [Các app khác lưu từ và dựng bộ ôn thế nào](#1-các-app-khác-lưu-từ-và-dựng-bộ-ôn-thế-nào)
2. [Đối chiếu với ReadingPro](#2-đối-chiếu-với-readingpro)
3. [Các vấn đề người dùng nêu](#3-các-vấn-đề-người-dùng-nêu)
4. [Việc nên làm tiếp](#4-việc-nên-làm-tiếp)
5. [Câu hỏi còn mở](#5-câu-hỏi-còn-mở)

## 1. Các app khác lưu từ và dựng bộ ôn thế nào

| App | Cách lưu từ | Cách dựng phiên ôn | Xuất dữ liệu |
|---|---|---|---|
| **Anki** | Note (dữ liệu) → sinh ra một hoặc nhiều Card (mặt hỏi). Card nằm trong Deck, deck có thể lồng nhau (subdeck). | Mỗi deck có giới hạn thẻ mới/ngày **và** giới hạn thẻ ôn/ngày. Có tuỳ chọn hiện thẻ mới sau hoặc trộn với thẻ ôn. Khi ôn có phím tắt Space để lật, 1–4 để chấm điểm. | Import/export CSV và gói `.apkg` |
| **Quizlet** | "Study set" gồm các cặp thuật ngữ–định nghĩa | Nhiều chế độ học: Flashcards, Learn, Write, Spell, Test | Import/export CSV |
| **Memrise** | Course gồm các từ | Learn new, Review, Speed Review, Difficult Words | Không có, phải dùng extension bên thứ ba |
| **Duolingo** | Từ đi theo bài học, người dùng không tự lưu | Luyện tập ôn cơ bản nằm trong app chính | Không có |
| **LingQ / Readlang** (cùng kiểu đọc → lưu từ như ReadingPro) | Lưu từ trong lúc đọc, kèm câu ngữ cảnh | SRS tích hợp, đơn giản hơn Anki | **Xuất sang Anki/CSV kèm câu ngữ cảnh.** Người dùng LingQ dùng tính năng này rất nhiều vì SRS trong app không hiện lịch ôn sắp tới. |

Những mẫu thiết kế lặp lại ở nhiều app:

1. Từ và thẻ ôn là hai khái niệm khác nhau. ReadingPro gộp làm một, việc này vẫn ổn ở quy mô hiện tại.
2. Có giới hạn cả thẻ mới lẫn thẻ ôn mỗi ngày (Anki), để phiên ôn không bị quá dài khi tồn đọng.
3. Người dùng cần thấy rõ có bao nhiêu thẻ mới, bao nhiêu thẻ đang học, bao nhiêu thẻ đến hạn. Màn hình deck của Anki hiện đủ ba con số này bằng ba màu.
4. Ôn bằng bàn phím là chuẩn của nhóm người học nghiêm túc.
5. Với các app "đọc rồi lưu từ", câu ngữ cảnh là điểm mạnh nhất và được đưa lên thẻ ôn.

## 2. Đối chiếu với ReadingPro

| Khía cạnh | ReadingPro hiện tại | So với chuẩn |
|---|---|---|
| Lưu từ | Một mục = term + translation, kèm câu ngữ cảnh và bài đọc | Ngang LingQ/Readlang. Tốt. |
| Bộ từ | Phẳng, mỗi từ một bộ, có bộ Mặc định | Đơn giản hơn subdeck của Anki. Đủ dùng. |
| Thẻ mới/ngày | Có, theo từng bộ (mặc định 10) | Giống Anki |
| Thẻ ôn/ngày | **Không có giới hạn** | Anki có. Nên thêm nếu muốn tránh phiên ôn quá dài. |
| Thứ tự | Thẻ đến hạn trước, thẻ mới sau | Giống mặc định "Show after reviews" của Anki |
| Bộ lập lịch | FSRS (ts-fsrs), có bản xem trước khoảng thời gian cho từng nút | Ngang Anki hiện đại |
| Chế độ học | Chỉ lật thẻ | Quizlet và Memrise có thêm chế độ gõ đáp án và trắc nghiệm |
| Xuất | Có nút nhưng chưa hoạt động | Thiếu so với LingQ và Readlang |

## 3. Các vấn đề người dùng nêu

### 3.1 Giao diện ôn tập nhạt

Hiện trạng (`review-card.tsx`, `review-page.tsx`): một khung trắng chứa từ; sau khi lật thì hiện nghĩa, câu ngữ cảnh và link bài đọc; bên dưới là 4 nút viền chỉ có chữ màu. Phía trên chỉ có dòng "Còn N thẻ". Màn kết thúc chỉ hiện "Bạn đã chấm N lượt thẻ".

Nên thêm, xếp theo hiệu quả trên chi phí:

1. **Thanh tiến độ cùng bộ đếm ba màu** (Mới, Đang học, Đến hạn) ở đầu phiên, giống màn hình deck của Anki.
2. **Phím tắt:** Space hoặc Enter để lật, phím 1–4 để chấm. Hiện gợi ý phím ngay trên từng nút.
3. **Câu ngữ cảnh ở mặt trước, che từ cần học** (dạng cloze, ví dụ "The ___ was delayed"). Đây là lợi thế riêng của một app đọc. Mặt sau mới hiện từ và nghĩa.
4. **Phát âm:** dùng Web Speech API (`speechSynthesis`) của trình duyệt, không tốn chi phí.
5. **Nút chấm điểm có nền màu nhạt theo mức** (đỏ, cam, xanh lá, xanh dương) thay vì chỉ viền, và có hiệu ứng lật thẻ ngắn.
6. **Màn kết thúc có phân bố số lượt theo từng mức**, thời gian ôn, và số thẻ sẽ đến hạn ngày mai. `ReviewLog` đã có sẵn dữ liệu này.

Chế độ gõ đáp án hoặc trắc nghiệm kiểu Quizlet là bước sau. Phần này chỉ nên làm nếu đồ án cần thêm điểm cộng.

### 3.2 Nút thêm trông xấu

Có hai chỗ là ứng viên:

- **Ô "Bộ mới" viền nét đứt** ở cuối lưới bộ từ (`vocabulary-set-list.tsx`). Ô này chỉ đưa con trỏ vào ô nhập tên ở thanh công cụ, tức là trùng chức năng với nút "Bộ mới" ngay phía trên. Ngoài ra nó có hai lớp viền nét đứt (cả khung ngoài lẫn ô icon). Đề xuất: bỏ ô này đi, hoặc cho nó mở hẳn một dialog tạo bộ và bỏ cặp ô nhập + nút trên thanh công cụ. Không nên giữ cả hai.
- **Thanh công cụ của tab "Bộ từ"** đang dồn trên một hàng: ô nhập tên, nút "Bộ mới", ô số lượng và nút "Tạo bộ từ tự động". Gom tất cả vào một dialog "Tạo bộ" có hai lựa chọn (thủ công hoặc tự động) sẽ gọn hơn nhiều.

### 3.3 Nút Xuất chưa hoạt động

Nút này không có `onClick`. Đề xuất cách đơn giản nhất: tạo file CSV ngay trên client từ dữ liệu `vocabularyQueries.list()` đã tải sẵn, gồm các cột `term, translation, partofSpeech, status, contextSentence, dueAt`. Dùng BOM UTF-8 để Excel đọc đúng tiếng Việt. Anki và Quizlet đều import được CSV. Xuất file `.apkg` của Anki không cần thiết. Nếu nút xuất phải tôn trọng bộ lọc trạng thái đang chọn thì chỉ xuất danh sách đã lọc.

### 3.4 Header trang từ vựng và nút Ôn tập

Phần hợp lý: tiêu đề và nút hành động chính nằm cùng một hàng; nút Ôn tập là nút chính (primary); 5 thẻ thống kê dùng màu khớp với trạng thái.

Phần nên sửa:

1. **Con số trên badge** là `cards.length`, tức thẻ đến hạn cộng thẻ mới, nhưng không có nhãn. Nên tách thành hai số, ví dụ "12 đến hạn · 5 mới", hoặc chỉ hiện số thẻ đến hạn và đưa số thẻ mới vào tooltip.
2. Khi không có thẻ nào, nút vẫn sáng như bình thường. Nên đổi sang trạng thái phụ, ví dụ "Đã ôn xong hôm nay".
3. Thẻ thống kê "Đang ôn" (trạng thái `REVIEW`) dễ bị hiểu nhầm là "đến hạn ôn". Nên đổi nhãn thành "Đã thuộc" hoặc "Ôn định kỳ", và thêm một chỉ số "Đến hạn hôm nay", vì người dùng cần con số này nhất.
4. Hai đường vào phiên ôn ("Ôn tập" ở header ôn toàn bộ, "Ôn tập →" trên từng bộ) là hợp lý. Chỉ nên ghi rõ nút ở header là "Ôn tất cả".

## 4. Việc nên làm tiếp

1. Sửa lỗi: nối nút Xuất CSV, và cho ô tìm kiếm và phân trang hoạt động (lỗi đã phát hiện ở lần rà trước).
2. Header: tách badge thành số thẻ đến hạn và số thẻ mới, thêm chỉ số "Đến hạn hôm nay", đổi nhãn "Đang ôn".
3. Tab Bộ từ: thay thanh công cụ và ô nét đứt bằng một dialog "Tạo bộ".
4. Giao diện ôn: thanh tiến độ, phím tắt, mặt trước dạng cloze với câu ngữ cảnh, phát âm, nút có nền màu, màn kết thúc có thống kê.
5. Tuỳ chọn: giới hạn thẻ ôn mỗi ngày theo bộ, và chế độ gõ đáp án.

Bắt đầu bằng `/ak:plan` cho mục 2–4. Mục 1 có thể chạy thẳng `/ak:fix`.

## 5. Câu hỏi còn mở

- "Nút thêm" mà người dùng nói là ô "Bộ mới" viền nét đứt hay nút "Thêm từ" trên thanh công cụ? Báo cáo này giả định là ô nét đứt.
- File xuất cần định dạng gì: CSV chung, hay CSV có cột sắp sẵn theo mẫu note của Anki?
- Có muốn thêm giới hạn thẻ ôn mỗi ngày không? Việc này cần thêm cột vào bảng `VocabularySet`.

## Nguồn

- [Anki manual: Deck options](https://docs.ankiweb.net/deck-options.html?highlight=FSRS)
- [Anki forum: parent vs subdeck behavior](https://forums.ankiweb.net/t/confused-about-parent-vs-subdeck-behavior-in-anki/66619)
- [Tinycards vs Quizlet vs Anki](https://felixwong.com/2017/08/tinycards-vs-quizlet-vs-anki-the-best-app-for-language-flashcards/)
- [Best flashcard apps for vocabulary 2026](https://whatistheeasiestlanguagetolearn.pages.dev/blog/best-flashcard-apps-vocabulary)
- [Memrise export (third-party)](https://awesome.ecosyste.ms/projects/github.com%2Fraineorshine%2Fmemrise-export)
- [Readlang forum: exporting flashcards to Anki](https://forum.readlang.com/t/exporting-flashcards-to-anki/40)
- [LingQ forum: export vocabulary to Anki works well](https://forum.lingq.com/t/export-vocabulary-to-anki-works-well/1867698)
- [LingQ forum: SRS calendar](https://forum.lingq.com/t/is-there-an-srs-calendar-available/72205)
