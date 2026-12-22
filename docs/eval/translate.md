# Eval cases: word translation

The app translates a word into Vietnamese as used in its sentence, and gives its base form and part of speech.

- **What runs:** the JSON files in `evals/translate/cases/`. Evals do not read this page, so changes approved here must be copied to the JSON.
- **How to review:** tick `[x]` in the list at the end of the page, or write the change you want next to the case name.

## How cases are scored

- **Code checks only, no judge:** the translation contains at least one accepted meaning, and the base form and part of speech match.

## Cases

| Case | Word | Sentence | Accepted meanings | Base form | Part of speech |
|---|---|---|---|---|---|
| although-conjunction | although | Although it was late, the lights were still on. | mặc dù, dù, tuy | although | CONJUNCTION |
| bank-money | banks | Most banks close early on Friday. | ngân hàng | bank | NOUN |
| bank-river | bank | We sat on the bank of the river and watched the boats. | bờ | bank | NOUN |
| book-verb | booked | We booked two seats for the evening show. | đặt | book | VERB |
| children-noun | children | The children planted seeds in the garden. | trẻ, đứa trẻ | child | NOUN |
| decision-noun | decisions | Good decisions take time. | quyết định | decision | NOUN |
| despite-preposition | despite | The ferry sailed despite the strong wind. | mặc dù, bất chấp, dù | despite | PREPOSITION |
| fine-noun | fine | He paid a fine for parking there. | tiền phạt, khoản phạt | fine | NOUN |
| happier-adjective | happier | The children seem happier in their new school. | vui, hạnh phúc | happy | ADJECTIVE |
| light-adjective | lighter | This bag is lighter than the old one. | nhẹ | light | ADJECTIVE |
| light-verb | light | Please light the candles before dinner. | thắp, đốt, châm | light | VERB |
| looked-verb | looked | He looked at the map for a long time. | nhìn, xem | look | VERB |
| quickly-adverb | quickly | The water rose quickly after the storm. | nhanh | quickly | ADVERB |
| run-manage | runs | My uncle runs a small bakery. | điều hành, quản lý, kinh doanh | run | VERB |
| running-verb | running | She is running to catch the bus. | chạy | run | VERB |

## Approval

- [ ] although-conjunction
- [ ] bank-money
- [ ] bank-river
- [ ] book-verb
- [ ] children-noun. **Check:** changed: "con" was removed because it also accepted wrong translations such as "con vật" (animal).
- [ ] decision-noun
- [ ] despite-preposition
- [ ] fine-noun
- [ ] happier-adjective
- [ ] light-adjective
- [ ] light-verb
- [ ] looked-verb
- [ ] quickly-adverb
- [ ] run-manage
- [ ] running-verb
