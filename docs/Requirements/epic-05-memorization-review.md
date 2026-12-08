# EP-05 · Memorization & Review

**PRD Solution area:** 5. Memorize them

From the word bank the learner builds word sets and memorizes them through spaced repetition,
with each word carrying its passage context into review. On a Pro subscription, an AI quiz
tests words already learned and sends the missed ones back to relearning.

As in Anki, a word is a note and is studied through its card, which has the schedule. A word
has exactly one card; the word's note type decides what the card asks:

| Note type | Card |
|---|---|
| Từ → Nghĩa (Basic) | word → meaning |
| Gõ từ tiếng Anh | meaning shown, the English word typed and compared letter by letter |
| Điền từ vào câu (Cloze) | the sentence with the word blanked; needs a sentence that holds the word |

There is no two-way type: Anki's "Basic (and reversed card)" and "Basic (optional reversed
card)" notes are imported as Từ → Nghĩa.

A set has a default note type, chosen when it is created and changed in "Cài đặt bộ"; a word
saved into it gets that type unless another is picked, and falls back to Basic when it has no
sentence for a cloze. Changing a word's type keeps its card and schedule; only what the card
asks changes. "Cài đặt bộ" can also give every word of the set the new type.

A set is one level: sets do not nest, and every word is in exactly one set. A word lands in
the set picked when saving it. Words saved without a set go into the default set. Any set can be deleted: deleting the
default set hands that role to the oldest other set, and deleting the only set leaves an
empty set named "Mặc định". Moving a
word into another set takes it out of the one it was in. The review schedules live on the
word's cards and move with it.

Study settings are one per user and apply to every set.

A card here is a word-bank entry reviewed on a schedule across passages. It is not the
passage flashcard artifact of US-05, which belongs to a single passage and keeps only its
latest run score.



## US-12 · Organize words into sets manually

Organize saved vocabulary into sets, 
**Acceptance criteria**

```gherkin
Scenario: Create a manual set
  Given I have saved words in my word bank
  When I group selected words into a named set
  Then the set is saved and available for review
  And each selected word leaves the set it was in

Scenario: Take a word out of a set
  Given a word is in a set other than the default set
  When I remove it from that set
  Then the word returns to the default set and keeps its schedule

Scenario: Delete a set
  Given any set
  When I delete it
  Then I am first shown how many words will go
  And on confirming, the set and its words are deleted for good

Scenario: Delete the only set
  Given I have one set
  When I delete it
  Then an empty set named "Mặc định" takes its place
```

- The vocabulary page lists every set with the New, Learning and Due cards waiting today.
- Names are unique per user, cannot contain "::" or start or end with ":".
- "Duyệt" lists every word. It filters by one of: due, overdue, added or studied today, a
  status, or a set; it searches term and translation and sorts by column. The selected word's
  text, set and note type can be edited there, and its card acted on.

## US-13 · Review learned words with an AI quiz (Pro)

As a Pro subscriber, I can test words I have already learned with a short AI-written quiz,
and send the ones I got wrong back to relearning.

**Acceptance criteria**

```gherkin
Scenario: Quick review with defaults
  Given I am a Pro subscriber
  When I open "Ôn tập bằng AI"
  Then a "Ôn nhanh" card is ready: the deck I opened it from (or all decks), "Thông minh",
    10 questions the first time, or else my last quiz's choices
  And the uses left this month show under "Tạo bài ôn"
  And "Tuỳ chỉnh" folds the deck, the word filters (chips) and 5, 10 or 20 questions

Scenario: Create in the background
  When I press "Tạo bài ôn"
  Then the quiz is saved at once and listed under "Bài ôn của bạn" as "Đang soạn…"
  And I may close the dialog; a toast says when it is ready, and the button shows how many are ready

Scenario: Take it in focus mode
  Given a ready quiz
  When I press "Làm bài" or "Làm tiếp"
  Then it opens on its own page /vocabulary/quiz/:id, one question at a time, 4 options, keys 1-4
  And a right answer moves on after a second; a wrong one waits with the explanation
  And each answer is saved, so I can leave and continue where I stopped

Scenario: Results
  Then I see my score, and the change from my last finished quiz on the same deck
  And each missed word is a row marked "Ôn lại"; tapping it switches to "Tôi biết"
  And "Xong" grades the "Ôn lại" words Again: they move to relearning

Scenario: After a study session
  Given I finished a study session
  Then the summary offers "Ôn thêm bằng AI" (smart, 10 questions, this deck), made in the background

Scenario: Generation fails
  When the model fails after its retries
  Then the quiz shows "AI không tạo được · đã hoàn lượt", the use is given back, and "Thử lại"
    runs it again on the same words for one use

Scenario: Not enough words
  Given fewer than 4 learned words match the chosen filters
  Then I am told so, and no quota is used

Scenario: Free
  Given I am on the free tier
  Then the button and the deck menu item carry a "Pro" mark
  And opening it shows what it does, one sample question to try, and "Xem gói Pro" or "Để sau"
  And the study summary shows one quiet line with a link to the plans, never a popup
  And the API refuses with plan.pro_required
```

- The server picks the words, never the model. NEW and suspended cards are never included.
  Filters: **Thông minh** (default, alone: forgotten today, fading and lapsed words first,
  topped up with learned ones), **Vừa quên hôm nay** (rated Again today), **Sắp quên** (review
  cards whose days since review reach 0.9 of their stability), **Hay quên** (2 or more lapses),
  **Đã thuộc** (cards in review) and **Ôn gần đây** (reviewed in the last 7 days). Several
  filters take words matching any of them; twice the size is taken, then a random pick.
- Question types, chosen by the server: meaning, cloze (always used when the word has a
  sentence) and usage. A meaning question always answers with the stored meaning.
- The quiz is stored in `VocabularyQuiz` (status, picked words, questions, answers so far,
  when it was applied). A background workflow writes the questions, as for studio artifacts;
  the client polls while one is being written. The dialog lists the 10 newest quizzes.
- Malformed questions are dropped; if fewer than half survive the run fails.
- Each quiz uses one `review_quiz` unit (Pro: 30 per month, Free: none), counted when it is
  saved and given back when the workflow fails.
- Answers are checked in the browser; the quiz is self-study. Only the words the learner
  confirms are graded, through the same scheduler as a study session, and correct answers are
  not graded, so a quiz never lengthens an interval.

---

## US-14 · Review due cards with spaced repetition

Review due cards through spaced repetition schedules 

**Acceptance criteria**

```gherkin
Scenario: Review due cards
  Given I have cards due for review
  When I start a review session
  Then the system presents each due card and records my session

Scenario: Nothing due
  Given I have no cards due
  When I open review
  Then the system shows an "all caught up" state and disables starting a session

Scenario: Review one set
  Given a set with cards due
  When I press "Học" on that set
  Then the session presents the cards of that set and no others
```

- Learning cards come first; due reviews and new cards follow in the order chosen in the
  settings (reviews first, new first, or mixed). New cards come oldest saved first or at random.
- The daily limits for new and review cards count ratings across all sets in the user's local
  day. A review card is due for the whole local day it falls on; learning steps wait for their
  moment and are never limited.
- A session starts with the first thing done to a card; one that belongs to no set is a
  review of all sets.
- Cards follow Anki's default layout: the back repeats the front above a rule, then the answer.
  A word → meaning card shows the word; a typing card shows the meaning; a cloze card shows
  the blanked sentence. Typed answers mark wrong letters struck
  through and missed letters underlined; the learner still rates the card.
- Space or Enter flips (Enter in the answer box for a typing card), 1–4 rate; Esc leaves editing.
- A finished session shows the cards answered, remembered and forgotten, the forgotten words
  and how many cards will be due by tomorrow.

## US-14b · Study settings

- "Cài đặt" on the vocabulary page: new cards per day (default 10), maximum reviews per day
  (200), new-card order, what to study first, review level (light, normal, deep: desired
  retention 85%, 90%, 95%). "Khôi phục mặc định" restores them. Nothing is spoken on its own:
  the word is heard only from its UK and US buttons.

## US-14c · Act on a card

```gherkin
Scenario: Put a card aside
  Given a card in a study session
  When I bury it
  Then it does not return before my next local day
  When I suspend it
  Then it is left out of every review until I switch it back on

Scenario: Change the schedule
  When I set a due date
  Then the card is due that day, and a NEW card becomes a review card
  When I reset it
  Then it is NEW again, either at its old place among new cards or at the end,
    keeping or clearing its review and lapse counts

Scenario: Undo
  Given an action taken in this study session: a rating, bury, suspend, due date, reset or delete
  When I press "Hoàn tác"
  Then the card and its history are as before that action, newest action first
  But not when the word was changed elsewhere since
```

- Every action but delete applies to the card shown. Delete removes the word with all its
  cards, and undo brings them all back.
- "Sửa" edits the term, translation, part of speech and example during the session; edits are
  not undone.
- "Duyệt" offers set due date, the four ratings, reset, suspend and delete, without undo. A
  rating given there counts toward the daily limits and statistics.

## US-16 · Statistics

- "Thống kê" shows today's cards answered, study time, share remembered and words added; words
  added and reviews over 1 month, 3 months or 1 year; a year calendar of study days; and the
  number of cards per status, suspended ones counted apart. Days are the user's local days.

---

## US-15 · Rate recall to schedule the next review


Rate how well I recalled each card, the schedule
adapts to my actual retention.

**Acceptance criteria**

```gherkin
Scenario: Rate a card
  Given I am reviewing a due card
  When I rate my recall quality
  Then the system updates the card's interval and next review date
```

- Ratings are Again / Hard / Good / Easy. A poor recall shortens the interval; a strong
  recall lengthens it.
- Each card has one review status, set by the scheduler (and by set due date and reset): NEW (never reviewed),
  LEARNING (first short learning steps), REVIEW (scheduled in days), RELEARNING (forgotten
  during review, back to short steps). The learner cannot edit it by hand.
