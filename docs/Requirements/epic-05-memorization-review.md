# EP-05 · Memorization & Review

**PRD Solution area:** 5. Memorize them

From the word bank the learner builds word sets — manually, or with the AI generator on a
Pro subscription — and memorizes them through spaced repetition, with each word carrying its
passage context into review.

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

## US-13 · Generate themed sets with AI (Pro)

As a Pro subscriber, I can have my words sorted into themed sets with examples, instead of
filing and writing them by hand.

**Acceptance criteria**

```gherkin
Scenario: Preview
  Given I am a Pro subscriber with at least 2 due or new words in a source set
  When I give a topic name, a source set and a size of 5 to 50 words, and generate
  Then I see 1 to 5 topic groups holding each chosen word exactly once
  And each word without a sentence shows a new example marked "AI" with its Vietnamese
  And nothing is saved yet

Scenario: Save the preview
  Given a preview
  When I press "Lưu bộ"
  Then one set "Name - Group" per group is created, or reused when it exists
  And the words move into them
  And empty example sentences and "other" parts of speech are filled in, all or nothing
  And a word that has a sentence by then keeps it

Scenario: Cancel or retry
  When I cancel while it is generating
  Then nothing is saved
  When I press "Tạo lại" on a preview
  Then a new preview is made and counts as another use

Scenario: Not enough words
  Given fewer than 2 due or new words in the source set
  Then I am told so, and no quota is used

Scenario: Not Pro
  Given I am on the free tier
  Then the option is not offered, and the API refuses with plan.pro_required
```

- Words are taken from the source set, suspended words left out: due words first, then
  new words. The dialog opens on the default set.
- Each preview uses one `set_generate` unit (Pro: 30 per month), counted before the model is
  called and not refunded when the call fails or is cancelled.
- The model only groups words, writes examples and names a missing part of speech. It cannot
  add or delete words or change a term or translation. An example that does not contain its
  term is discarded, so that word stays without one.
- The new example appears on the review card (blanked on the front) with its translation.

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
