# EP-04 · Vocabulary Capture

**PRD Solution area:** 4. Capture words

The learner gets the meaning of any word efficiently — through inline translation and an
in-app dictionary, in the study page and on a dedicated standalone page — and stores chosen
words, with their passage context, into a word bank.

---

## US-10 · Look up a selection in the study page

Look up a word selected in a passage I own, to understand it without leaving the page.

**Acceptance criteria**

```gherkin
Scenario: Look up a word (every plan)
  Given I select an English word in a passage I own and press "Dịch"
  Then the Studio "Tra từ" view opens, expanding the Studio panel if it was collapsed
  And it shows the dictionary entry: headword, UK and US pronunciation, meanings grouped by part of speech, and examples
  And the lookup is added to the passage's "Từ đã tra" list
  And no AI model is called

Scenario: Inflected word
  Given I look up "running", "went" or "studies"
  Then the base form ("run", "go", "study") is shown, marked "Dạng gốc"
  And when the inflected word has its own entry ("running"), that entry comes first and the base form follows

Scenario: Phrasal verb in the sentence
  Given the words right after the selection form an idiom of the entry ("looks after" → "to look after")
  Then that idiom is shown first, marked "Theo câu"

Scenario: Word not in the dictionary
  Given the dictionary has no entry for the word or its base forms
  Then the view says so and offers the outside translators
  And nothing is added to "Từ đã tra"

Scenario: Lookup history
  Given I looked a word up in a passage
  Then its row stays in "Từ đã tra" after a reload, reopens the entry, and can be deleted
  And looking it up again keeps one row and moves it to the top
  And deleting the passage deletes its rows

Scenario: AI meaning in context, on request (Pro)
  Given I am on the Pro plan and press "Dịch"
  Then the same Studio view opens, and no AI model is called yet
  When I press "Dịch theo ngữ cảnh"
  Then the view shows the AI meaning of the word in its sentence, which I can pick and save

Scenario: AI meaning for a Free user
  Given I am on the Free plan
  Then "Dịch theo ngữ cảnh" is locked with a note that it is part of Pro
  And a Free user who calls the AI translation endpoint directly is refused (plan.pro_required)
```

- Meanings come from the OVDP / Hồ Ngọc Đức English-Vietnamese dictionary, imported into
  the database (see the README, "Dictionary data"). Only single-word headwords are imported;
  phrasal verbs live inside the verb's entry as idioms.
- Pronunciation is fetched by the server and kept for 30 days (1 day when the word has none):
  the IPA from the Free Dictionary API (dictionaryapi.dev), whose own audio files are no longer
  served, and the recordings from Wikimedia Commons (`En-uk-<word>.ogg`, `En-us-<word>.ogg`). Each of the UK and US buttons shows its
  IPA and plays a real recording; without one, the device's own voice in that accent reads the
  word. With neither, the button is dimmed and cannot be pressed. The same buttons appear on review cards and in
  "Duyệt".
- The view also opens outside translators (Google Dịch for the word or the sentence,
  Cambridge, Oxford Learner's, DeepL) in one reused popup window.
- The AI meaning is cached on the client for the current session and is not stored.
  "Từ đã tra" stores the word, the selected text and its sentence, not the meanings.

## US-11 · Save a word with its passage context


Save a selected word together with the sentence it appeared in,
review it later with the passage where I first met it.

From the "Tra từ" view, I pick a dictionary meaning (or the AI meaning, on Pro) or type my
own, choose its part of speech and the set it goes into, and save it. The saved word is the headword of the entry the
meaning came from, so picking a meaning of "run" while reading "running" saves "run".

**Acceptance criteria**

```gherkin
Scenario: Save a new word
  Given I have selected a word in a passage I own
  When I save it
  Then the word, its translation, the sentence it appeared in, and its passage are stored in my word bank
  And the word is marked NEW
  And the word is placed in the set I picked

Scenario: Pick the set
  Given I used a set the last time I saved a word
  When I open a save form (the "Tra từ" view or "Thêm từ")
  Then that set is preselected, or my default set when it no longer exists

Scenario: Save a duplicate
  Given the same word with the same translation is already saved
  When I save it again
  Then I am warned and shown each saved copy with its set
  And nothing is saved unless I choose "Vẫn lưu"
  When I choose "Vẫn lưu"
  Then a second word is saved, with its own review schedule

Scenario: Edit into a duplicate
  Given two saved words
  When I edit one so its term and translation match the other
  Then the edit is saved
```

- Each word keeps one context: the sentence it was saved with. It is shown on its review
  card, not used as a translation cache.
- "The same word with the same translation" means the same term and the same translation
  after normalization: trimmed, whitespace collapsed, lowercased. "Run" / "run" and
  "Chạy" / "chạy" match; "chạy" / "chạy bộ" do not.
- "Thêm từ" on the vocabulary page follows the same set and duplicate rules.

---

## US-11b · Export and import sets as text files

I can take my words out as a text file Anki reads, and bring words in.

**Acceptance criteria**

```gherkin
Scenario: Export
  Given words in my sets
  When I choose "Xuất bộ" and one set or every set
  Then I get a text file Anki imports without mapping columns
  And each note keeps its note type under Anki's own name (Basic, Basic (type in the
    answer), Cloze) and its set as the deck
  And a Basic note has the word on the front; the translation, part of speech and the
    sentence with the word bolded on the back

Scenario: Import
  Given an exported file, or a "Notes in Plain Text" export of notes of Anki's default types
  When I choose it with "Nhập bộ"
  Then I see the sets in the file, marked new or existing, and every row that cannot be read
    with its line number
  And I choose whether duplicates are skipped (the default) or added
  And rows that name no set go into the set I pick
  When I confirm
  Then the words are saved as NEW in one step and the missing sets are created
  And a nested deck name "A::B" becomes the set "A - B"
  And each note keeps its note type; a file without one is read as Basic
  And a "Basic (and reversed card)" or "Basic (optional reversed card)" note is read as Basic
  And a Cloze note whose sentence lost the word is listed as unreadable
```

- A file is limited to 2 MB and 2,000 rows; a set name to 60 characters.
- Review schedules are neither exported nor imported.
- Importing is available on every plan and uses no quota.
