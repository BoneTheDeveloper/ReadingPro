# Eval cases: vocabulary quiz

The app writes one question for each word the learner saved.

- **What runs:** the JSON files in `evals/suites/quiz/cases/`. Evals do not read this page, so a change here must also be made in the JSON.

## How cases are scored

Every question gets its own score.

- **Code checks:** every word has a question, and a cloze answers with the word itself and has at most 20 words.
- **Haiku** answers each question without seeing the key, then code compares the two. A question passes when the answers match and no other option is also correct. It also checks that the Vietnamese explanation is true and fits the correct answer.
- **The app sets the question type:** a word with a context sentence gets `cloze` (fill the blank). Other words rotate by position through `meaning` (pick the meaning), `usage` (pick the sentence that uses the word correctly) and `cloze`.

## Cases

### close-synonyms

Similar words must not both fit the same question.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| increase | tăng lên | VERB | meaning | - |
| raise | nâng lên | VERB | usage | - |
| rise | mọc lên, tăng | VERB | cloze | - |
| expand | mở rộng | VERB | meaning | - |
| extend | kéo dài | VERB | usage | - |

### context-cloze

Every word has a sentence, so all are cloze.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| shortage | sự thiếu hụt | NOUN | cloze | The storm caused a shortage of fresh food. |
| cancel | hủy bỏ | VERB | cloze | They had to cancel the morning crossing. |
| intense | căng thẳng, dữ dội | ADJECTIVE | cloze | A long night of study feels intense. |
| storage | sự lưu trữ | NOUN | cloze | The brain moves memories into longer-term storage. |

### no-context-mixed

No sentences, so types rotate.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| harvest | vụ thu hoạch | NOUN | meaning | - |
| reduce | giảm bớt | VERB | usage | - |
| reliable | đáng tin cậy | ADJECTIVE | cloze | - |
| gradually | dần dần | ADVERB | meaning | - |
| volunteer | tình nguyện viên | NOUN | usage | - |
| postpone | hoãn lại | VERB | cloze | - |

### phrases

Multi-word terms and unknown part of speech.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| look after | chăm sóc | PHRASE | meaning | - |
| run short of | cạn dần, thiếu | PHRASE | usage | - |
| carry out | tiến hành | PHRASE | cloze | - |
| in advance | trước, sớm | OTHER | meaning | - |

### polysemy

Words with several meanings; the stored meaning must be tested.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| bank | bờ sông | NOUN | cloze | We sat on the bank of the river. |
| light | nhẹ | ADJECTIVE | usage | - |
| book | đặt trước | VERB | cloze | - |
| fine | tiền phạt | NOUN | meaning | - |

### size-10

The app's default size, with and without sentences.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| borrow | mượn | VERB | meaning | - |
| deadline | hạn chót | NOUN | cloze | The deadline for the report is Friday. |
| curious | tò mò | ADJECTIVE | cloze | - |
| carefully | cẩn thận | ADVERB | meaning | - |
| neighbor | hàng xóm | NOUN | cloze | Our neighbor waters the plants when we travel. |
| improve | cải thiện | VERB | cloze | - |
| crowded | đông đúc | ADJECTIVE | cloze | The bus was so crowded that we had to stand. |
| give up | từ bỏ | OTHER | usage | - |
| evidence | bằng chứng | NOUN | cloze | - |
| rarely | hiếm khi | ADVERB | cloze | She rarely eats breakfast at home. |

### size-20

The largest size the app offers.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| borrow | mượn | VERB | meaning | - |
| deadline | hạn chót | NOUN | cloze | The deadline for the report is Friday. |
| curious | tò mò | ADJECTIVE | cloze | - |
| carefully | cẩn thận | ADVERB | meaning | - |
| neighbor | hàng xóm | NOUN | cloze | Our neighbor waters the plants when we travel. |
| improve | cải thiện | VERB | cloze | - |
| crowded | đông đúc | ADJECTIVE | cloze | The bus was so crowded that we had to stand. |
| give up | từ bỏ | OTHER | usage | - |
| evidence | bằng chứng | NOUN | cloze | - |
| rarely | hiếm khi | ADVERB | cloze | She rarely eats breakfast at home. |
| repair | sửa chữa | VERB | usage | - |
| journey | chuyến đi | NOUN | cloze | The journey across the desert took nine days. |
| honest | trung thực | ADJECTIVE | meaning | - |
| avoid | tránh | VERB | cloze | Drivers avoid the bridge in heavy rain. |
| ingredient | nguyên liệu | NOUN | cloze | - |
| suddenly | đột nhiên | ADVERB | meaning | - |
| damage | thiệt hại | NOUN | cloze | The storm caused serious damage to the roof. |
| depend on | phụ thuộc vào | OTHER | cloze | Many farmers depend on the river for water. |
| generous | hào phóng | ADJECTIVE | meaning | - |
| announce | thông báo | VERB | usage | - |
