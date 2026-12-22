# Ứng viên model cho từng task của ReadingPro

Ngày tra cứu: 2026-12-22. Giá tính theo USD trên 1 triệu token (vào / ra), lấy từ Vercel AI Gateway.

## Kết luận

`openai/gpt-6-luna` là lựa chọn mặc định hợp lý nhất: rẻ, nhanh, và là model duy nhất đã được đo trên eval của dự án
ở 4 task. Với passage và chat, chưa đủ bằng chứng để đổi khỏi DeepSeek.

## Ứng viên

| Model | Giá | Độ trễ p50 (endpoint hãng) | Tỉ lệ request trên Gateway |
|---|---|---|---|
| openai/gpt-6-luna | 0.10 / 0.50 | 0.44 s | 10.4% |
| anthropic/claude-haiku-5.5 | 0.10 / 0.50 (dưới 100K token) | 0.56 s | 4.1% |
| zai/glm-5.3-flash | 0.15 / 0.50 | 0.16 đến 1.6 s tuỳ nhà cung cấp | 6.6% |
| deepseek/deepseek-v4.1-flash | 0.30 / 1.20 (giá niêm yết; rẻ hơn ở vài nhà cung cấp) | 0.1 đến 1.6 s tuỳ nhà cung cấp | 31.1% (gộp 3 bản) |
| google/gemini-3.1-flash-lite | 0.25 / 1.50 | 0.69 s | ngoài nhóm đầu |
| openai/gpt-4o-mini (đang dùng) | 0.15 / 0.60 | chưa tra | ngoài nhóm đầu |

Độ trễ và tỉ lệ request là số đo trong 1 giờ và 1 ngày, thay đổi liên tục. Tỉ lệ request tính trên toàn Gateway,
phần lớn không phải ứng dụng học tiếng Anh, nên chỉ cho biết model nào phổ biến, không cho biết model nào tốt.

## Theo task

| Task | Đang dùng | Đề xuất | Ứng viên nên thử thêm | Bằng chứng |
|---|---|---|---|---|
| Câu hỏi đọc hiểu | gpt-4o-mini | gpt-6-luna | claude-haiku-5.5 | Đã đo: đáp án đúng 15/15 so với 12/15 |
| Quiz từ vựng | gpt-4o-mini | gpt-6-luna | claude-haiku-5.5 | Đã đo: 15/15 so với 8/15; chậm hơn khoảng 2 s |
| Flashcard | gpt-4o-mini | gpt-6-luna | glm-5.3-flash | Đã đo: ngang nhau |
| Dịch từ | gpt-4o-mini | gpt-6-luna | gemini-3.1-flash-lite | Đã đo: 45/45 so với 44/45; thời gian gần bằng |
| Nhãn tiêu đề và trình độ | gpt-4o-mini | gpt-6-luna | glm-5.3-flash | Chưa đo, chưa có eval riêng |
| Viết passage (dịch, đơn giản hoá) | deepseek-v4.1-flash | giữ, chờ đo | gpt-6-luna, claude-haiku-5.5 | Chỉ đo DeepSeek |
| Chat gia sư | deepseek-v4.1-flash | giữ, chờ đo | gpt-6-luna, claude-haiku-5.5 | Chỉ đo DeepSeek |
| Judge (chỉ trong eval) | claude-sonnet-5.5 | giữ | không | Judge nên mạnh hơn model được chấm |

Chi phí passage đo được với DeepSeek là khoảng $0.003 mỗi bài. Nếu gpt-6-luna sinh số token tương đương thì còn
khoảng $0.0003; đây là ước tính, chưa đo.

## Rủi ro cần biết

- **Dữ liệu người dùng:** cùng một model được nhiều nhà cung cấp phục vụ. Endpoint `deepseek`, `novita`,
  `tencent`, `zai` không cam kết đầy đủ "không lưu" hoặc "không dùng để huấn luyện". App gửi văn bản người dùng
  tải lên, nên cân nhắc bật lọc zero data retention trên Gateway.
- **DeepSeek có giá giờ cao điểm** gấp đôi ở một số nhà cung cấp.
- **claude-haiku-5.5 không nhận `temperature`**, trong khi passage và chat đang đặt tham số này.
- **Benchmark bên ngoài mâu thuẫn nhau.** Một bài thử 13 task xếp Luna trên Haiku; bảng của Anthropic xếp ngược
  lại. Một benchmark dịch của Lingo.dev (nhà cung cấp tự chạy) cho họ model OpenAI điểm tiếng Việt cao. Không nên
  trích các số này vào đồ án như bằng chứng độc lập.

## Bước tiếp theo

1. Thử `gpt-6-luna` và `claude-haiku-5.5` trên eval passage và chat, 3 lần mỗi case.
2. Đổi model cho 4 task đã đo nếu đồng ý.

## Nguồn

- Giá, độ trễ, nhà cung cấp, bảng phổ biến: https://ai-gateway.vercel.sh/v1/models và Vercel AI Gateway
- https://openrouter.ai/compare/anthropic/claude-haiku-5.5/openai/gpt-6-luna
- https://www.techverdict.io/articles/gpt-6-luna-vs-gemini-3-8-flash-vs-haiku-2026
- https://www.datacamp.com/blog/claude-haiku-5-5-vs-gpt-6-luna
- https://lingo.dev/en/benchmarks/llm-translation-edition-1
- Kết quả đo nội bộ: `evals/.evalite.db`

## Câu hỏi còn mở

- Bạn có yêu cầu bắt buộc zero data retention không?

## Kết quả thử nghiệm passage và chat (2026-12-22)

Passage: 10 case, 1 lần mỗi case. Chat: 5 case, 2 lần mỗi case. Judge: claude-sonnet-5.5.
Thời gian và chi phí passage chỉ tính bước viết bài.

| Model | Passage (điểm) | faithfulness | Passage: thời gian / chi phí | Chat (điểm) | Chat: thời gian / chi phí |
|---|---|---|---|---|---|
| gpt-6-luna | 91/100 | 10/10 | 2.4 s / $0.00016 | 39/40 | 1.2 s / $0.00007 |
| deepseek 1214 | 91/100 | 9/10 | 2.8 s / $0.0011 | 37/40 | 1.7 s / $0.00024 |
| deepseek 1017 | 90/100 | 6/10 | 7.5 s / $0.0033 | 39/40 | 1.1 s / $0.00029 |
| deepseek (đang dùng) | 86/100 | 5/10 | 10.5 s / $0.0046 | 37/40 | 1.3 s / $0.00026 |
| claude-haiku-5.5 | 85/100 | 2/10 | 4.3 s / $0.00043 | 35/40 | 2.3 s / $0.00027 |

Đề xuất sau thử nghiệm (thay cho đề xuất "giữ DeepSeek" ở trên): dùng gpt-6-luna cho passage và chat.
Mẫu nhỏ, và `task_requirements` của Luna chỉ đạt 5/10.
