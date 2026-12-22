# Eval cases: vocabulary quiz

The app writes one question for each word the learner saved.

- **What runs:** the JSON files in `evals/quiz/cases/`. Evals do not read this page, so changes approved here must be copied to the JSON.
- **How to review:** tick `[x]` to approve a case, or write the change you want right below it.

## How cases are scored

- **Code checks:** every word has a question, and the answer to a cloze question is the word itself.
- **The judge** answers each question without seeing the key, then code compares the two. The answers must match, and each question must have only one correct answer.
- **The app sets the question type:** a word with a context sentence gets `cloze` (fill the blank). Other words rotate by position through `meaning` (pick the meaning), `usage` (pick the sentence that uses the word correctly) and `cloze`.

## Cases

### close-synonyms

Similar words must not become distractors for each other.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| increase | tăng lên | VERB | meaning | - |
| raise | nâng lên | VERB | usage | - |
| rise | mọc lên, tăng | VERB | cloze | - |
| expand | mở rộng | VERB | meaning | - |
| extend | kéo dài | VERB | usage | - |

- [ ] Approved

### context-cloze

Every word has a sentence, so all are cloze.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| shortage | sự thiếu hụt | NOUN | cloze | The storm caused a shortage of fresh food. |
| cancel | hủy bỏ | VERB | cloze | They had to cancel the morning crossing. |
| intense | căng thẳng, dữ dội | ADJECTIVE | cloze | A long night of study feels intense. |
| storage | sự lưu trữ | NOUN | cloze | The brain moves memories into longer-term storage. |

- [ ] Approved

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

- [ ] Approved

### phrases

Multi-word terms and unknown part of speech.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| look after | chăm sóc | PHRASE | meaning | - |
| run short of | cạn dần, thiếu | PHRASE | usage | - |
| carry out | tiến hành | PHRASE | cloze | - |
| in advance | trước, sớm | OTHER | meaning | - |

- [ ] Approved

### polysemy

Words with several meanings; the stored meaning must be tested.

| Word | Saved meaning | Part of speech | Question type | Context sentence |
|---|---|---|---|---|
| bank | bờ sông | NOUN | cloze | We sat on the bank of the river. |
| light | nhẹ | ADJECTIVE | usage | - |
| book | đặt trước | VERB | cloze | - |
| fine | tiền phạt | NOUN | meaning | - |

- [ ] Approved
