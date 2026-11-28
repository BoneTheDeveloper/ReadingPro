# EP-05 · Memorization & Review

**PRD Solution area:** 5. Memorize them

From the word bank the learner builds word sets — manually, or automatically with a Pro
subscription — and memorizes them through one-way (English → Vietnamese) spaced repetition,
with each word carrying its passage context into review.

Sets work like Anki decks. Sets nest ("IELTS::Unit 1"), and every word is in exactly one set.
A word lands in the set picked when saving it. The default set always exists, stays at the top
level and cannot be deleted; moving a word into another set takes it out of the one it was in.
The review schedule lives on the word and moves with it.

Desired retention is a per-user setting. The number of new words introduced per day is a
per-set setting.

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

Scenario: Nest sets
  Given a set
  When I create a set under it, or move a set under it
  Then the set list shows it indented below its parent
  And a set cannot be moved into itself or a set below it

Scenario: Delete a set
  Given a set other than the default set
  When I delete it
  Then I am first shown how many sets below it and how many words will go
  And on confirming, the set, the sets below it and all of their words are deleted for good

Scenario: Default set
  Given my default set
  When I open it
  Then I can rename it but not delete or move it
```

- The set list is a tree with New, Learning and Due counts that include the sets below, and a
  mark on sets studied today. Sets can be collapsed. The default set is listed only while it
  holds words or sets; it can always be picked when saving. A set counts as studied when any
  of its words was rated, in any review.
- Names are unique among the sets with the same parent, cannot contain "::" or start or end
  with ":", and sets nest 5 levels at most.
- Each set has its own daily new-word limit, editable on the set.

## US-13 · Generate a word set automatically (Pro)

As a Pro subscriber, I can create a set in one step instead of picking words by hand.

**Acceptance criteria**

```gherkin
Scenario: Generate a set
  Given I am a Pro subscriber with words in my word bank
  When I ask for a generated set of N words
  Then the system creates a normal set and moves into it, from my default set,
    due words first, then NEW words, up to N

Scenario: Not Pro
  Given I am on the free tier
  When I try to generate a set
  Then the option is not available to me
```

- A generated set is an ordinary set: it has no special type or status and can be renamed,
  edited, and deleted like a manual set.
- Words the learner already filed in another set are not pulled into a generated set.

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
  When I start a review from that set
  Then the session presents the cards of that set and of every set below it, and no others

Scenario: Review all sets
  Given cards due in several sets
  When I start a review without choosing a set
  Then the session presents the cards of every set
```

- A session presents due cards first, then NEW cards. Each set contributes NEW cards up to
  what is left of its own daily limit, so a review of all sets adds up the sets' allowances.
  In a review of one set, that set's limit also caps the total of its subtree, counting the
  cards below it introduced earlier today.
- A review of all sets creates no set; it is recorded as a session that belongs to no set.
- The screen shows what is left as New / Learning / Due with a progress bar. When the card's
  sentence contains the word, the front shows the sentence with the word blanked; otherwise
  it shows the word. Space or Enter flips, 1–4 rate, R pronounces the word once it is visible.
- A finished session shows the count per rating and the time spent.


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
- Each word has one review status, set only by the scheduler: NEW (never reviewed),
  LEARNING (first short learning steps), REVIEW (scheduled in days), RELEARNING (forgotten
  during review, back to short steps). The learner cannot edit it by hand.
