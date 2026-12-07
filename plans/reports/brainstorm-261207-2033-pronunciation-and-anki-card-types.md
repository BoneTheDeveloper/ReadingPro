# Brainstorm: UK/US pronunciation and Anki-style card types

Date: 2026-12-07. Status: accepted direction, ready for `ak:plan`.

## Current state (evidence)

- Speech is browser-only, US-only: `src/client/features/vocabulary/lib/speak.ts`
  hard-codes `en-US`. Used by the review card (button, `R` key, `autoSpeak`).
- The dictionary (OVDP import) has one `phonetic` per entry, no UK/US split
  (`src/shared/dictionary/schema.ts`, shown in `dictionary-entry-view.tsx`).
  `VocabularyItem` stores no phonetic.
- One word = one card. FSRS state, `suspended`, `buriedUntil`, `requeuedAt` live
  on `VocabularyItem` (V1, V8). `ReviewLog` points at the item.
- The front of `review-card.tsx` silently becomes a cloze sentence whenever the
  word has a `contextSentence`. Anki's default Basic note shows only the front
  field, and the back repeats the front, a rule, then the back field. This
  mismatch is what the user reported.
- Free Dictionary API check (`/api/v2/entries/en/schedule`): returns IPA texts and
  mp3 URLs whose file suffix marks the accent (`-us`, `-uk`, `-au`). For this word
  it had US and AU audio but no UK audio, so coverage is partial and a TTS
  fallback is required. Audio is Wikimedia Commons, CC BY-SA.

## User decisions

| Question | Answer |
|---|---|
| Pronunciation source | Real audio from Free Dictionary API, browser TTS (en-GB / en-US) as fallback |
| Card types | Full Anki model: notes and cards split, reversed cards scheduled separately |
| Where the type is chosen | Per deck default (Basic), overridable per word |
| Basic front with a context sentence | Pure Anki: Basic always shows the word; the blanked sentence exists only in the Cloze note type. Existing words become Basic, so they lose the automatic cloze front unless switched to Cloze |

## Contract

- **Outcome:**
  1. Wherever a word is shown (lookup panel, save form, review card, Browse) the
     learner can play a UK and a US pronunciation and sees UK/US IPA when known.
     Auto-speak uses a preferred accent from study settings.
  2. Words follow Anki's default note types: Basic, Basic (and reversed card),
     Basic (optional reversed card), Basic (type in the answer), Cloze. Each card
     of a word has its own FSRS schedule. A deck has a default note type (Basic);
     a word can override it when added or edited. The review card follows Anki's
     default templates (back = front, rule, answer).
- **Constraints:** One forward-only Flyway migration (V9), database backed up
  first, local flyway per the no-Docker note. Existing schedules, review logs,
  suspend/bury/requeue state and statistics carry over unchanged (every existing
  word becomes a Basic note with one forward card holding its current state).
  Pronunciation lookups go through our server (cache in DB, timeout, no client
  call to the third party), never block saving or reviewing, and keep the CC
  BY-SA attribution. Existing error envelope, `validate()`, `requireSession`,
  `@/` alias and client/server/shared boundaries stay. `pnpm typecheck`, `lint`,
  `test`, `build`, `exec knip` stay green.
- **Non-goals:** Custom note types, fields or HTML templates; Image Occlusion;
  multi-cloze (`c1`, `c2`) beyond one blank per word; sibling burying options;
  paid cloud TTS; storing audio files ourselves; `.apkg`; per-card note-type
  editor UI like Anki's "Manage note types".
- **Acceptance criteria:**
  1. The lookup panel and review card show UK and US play buttons; a word with
     API audio plays that mp3, a word without it plays browser TTS in the right
     accent; the button is hidden only when neither exists. A second lookup of
     the same word hits the cache, not the API.
  2. Study settings have "Giọng đọc mặc định: UK / US"; auto-speak and the `R`
     key use it.
  3. After V9 every existing word has one forward card with identical
     `dueAt`/stability/difficulty/reps/lapses/status; old review logs still count
     in Stats.
  4. Basic shows only the word on the front; Basic (and reversed) creates a
     word→meaning and a meaning→word card, studied and rated separately; optional
     reversed adds the reverse card only when its toggle is on; type-in-answer
     shows an input and a character diff on the back; Cloze shows the context
     sentence with the word blanked and is rejected when the sentence lacks the
     word.
  5. Changing a word's note type adds the new cards as NEW and, after a
     confirmation naming how many schedules will be lost, deletes cards the new
     type no longer has.
  6. Daily new/review limits, deck counts, Browse rows, card actions, undo and
     Stats operate on cards. Export writes Anki's `#notetype column` so Anki
     imports each row with the right note type; import reads it back.

## Trade-offs

- **Pronunciation, Free Dictionary API + TTS fallback (chosen).** Depends most on
  the free API staying up and keeping its URL format. Fails first when it is
  down or rate-limits: the DB cache and TTS fallback keep the feature usable.
  Browser TTS alone was rejected because Linux/Firefox often lacks an en-GB
  voice, so the two buttons would sound the same.
- **Notes/cards split (chosen).** Depends most on moving every scheduling query
  (queue, limits, counts, actions, undo, stats, Browse, import/export) to the new
  card table without regressions. Fails first in the migration or a missed query
  that still reads item columns; mitigated by migrating state 1:1 and dropping the
  old item columns in the same V9 so any missed query errors in tests instead of
  silently reading stale data. The display-only alternative was cheaper but
  cannot give reversed cards their own schedule, which the user wants.

Better approaches: none. The recommended directions are the ones the user chose
(evidence: API probe above, current single-card schema in V1/V8).

## Sketch for the planner

- V9: `VocabularyCard (id, itemId, template 'forward'|'reverse'|'typing'|'cloze',
  FSRS columns, suspended, buriedUntil, requeuedAt)`, unique `(itemId, template)`;
  `VocabularyItem.noteType` + `addReverse`; `VocabularySet.defaultNoteType`;
  `ReviewLog.cardId`; `User.preferredAccent`; `PronunciationCache (term, ukIpa,
  usIpa, ukAudioUrl, usAudioUrl, fetchedAt)`. Copy item state into forward cards,
  then drop the moved item columns.
- Server: `GET /dictionary/pronunciation?term=` (cache, 3 s timeout, negative
  cache for misses); note-type → card set reconciliation in the item service.
- Client: `speak(text, accent)` with audio-first, TTS fallback; shared
  `PronunciationButtons`; review card renders by template.

## Unresolved questions

1. Memory says UI is settled before code during redesigns. Should the plan start
   with a design pass (review card per template, note-type picker, accent
   buttons) for your approval before implementation?

## Validation against Anki and other apps (2026-12-07)

| Idea | Reference behavior | Verdict |
|---|---|---|
| Five note types | Anki ships Basic, Basic (and reversed), Basic (optional reversed, via an "Add Reverse" field), Basic (type in the answer), Cloze | Matches |
| Type-in-answer back | Anki compares character by character (green correct, red wrong, gray missed) and the learner still rates the card; Quizlet auto-grades with ignore-case/punctuation options | Keep Anki: diff plus self-rating, no auto-grade. Add a non-color cue (strike/underline) for accessibility |
| Cloze | Anki Cloze is its own note type with `{{c1::}}` markup and multiple blanks | Deliberate simplification: one blank, the saved word inside its context sentence |
| Changing note type | Anki does it from the Browser; mapped cards keep scheduling, cards without a target template are dropped | Matches the "keep forward card, add new as NEW, drop extras" rule; our confirmation dialog is extra safety |
| Browse Cards/Notes toggle | Anki Browser has the same switch (Ctrl+Alt+T) | Matches |
| UK/US buttons with IPA | Not an Anki feature: Anki uses per-template `{{tts en_US:Field}}` and ships no TTS engine on Linux. Two-accent buttons come from learner dictionaries (Oxford Learner's offers British and American audio) | Pattern taken from dictionaries, not Anki; confirms the need for real audio over browser TTS |
| No audio on reverse/typing/cloze fronts | In Anki only fields placed on a side are spoken, so a meaning→word front says nothing | Matches |
| Card direction | Quizlet chooses term/definition per study session instead of per card | Alternative model, not adopted: Anki's per-card schedule was chosen |
