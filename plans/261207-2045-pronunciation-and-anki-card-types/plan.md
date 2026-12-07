---
title: "UK/US pronunciation and Anki note types"
description: "Real UK/US audio with TTS fallback, and Anki's five default note types with one schedule per card."
status: completed
priority: P1
effort: 3d
branch: bone/feat/pronunciation-and-card-types
tags: [vocabulary, dictionary, migration, review, ui]
created: 2026-12-07
---

# UK/US pronunciation and Anki note types

Contract, decisions and validation: [brainstorm report](../reports/brainstorm-261207-2033-pronunciation-and-anki-card-types.md).

## Decisions (closed)

1. Pronunciation comes from the Free Dictionary API through our server, cached in
   the database; browser TTS (`en-GB` / `en-US`) plays when a word has no audio.
2. Notes and cards are split like Anki. A card is `(itemId, ordinal)`; its
   template follows from the note type and the ordinal, so changing the note type
   keeps the schedule of every ordinal both types share (Anki maps cards by
   position the same way).
3. Five note types: `basic` [forward], `basic_reversed` [forward, reverse],
   `basic_optional_reversed` [forward, reverse only with `addReverse`],
   `basic_typing` [typing: the meaning is shown and the English word is typed],
   `cloze` [the context sentence with the word blanked].
4. A deck has a default note type (Basic). A word takes it when saved without
   one; a word may override it. Changing a deck's default can be applied to its
   existing words. A default of Cloze falls back to Basic for a word whose
   sentence does not contain it; an explicit Cloze without such a sentence is
   rejected (`vocabulary.cloze_needs_sentence`).
5. Basic always shows the word on the front (pure Anki). The blanked sentence
   exists only in Cloze.
6. Typing answers are compared character by character and still rated by the
   learner, as in Anki. Wrong characters are struck through, missing ones
   underlined, not only coloured.
7. Delete still removes the whole word (note) with all its cards, as in Anki.
8. Daily limits, deck counts, Browse, card actions, undo and the status counts in
   Stats work on cards. "Words added" stays a count of words.

## Phases

| # | Phase | Files |
|---|---|---|
| 1 | V9 migration: `VocabularyCard`, note type columns, `ReviewLog.cardId`, `ReviewUndo` card snapshot, `User.preferredAccent`, `Pronunciation` cache; backfill one forward card per word; drop the moved item columns | `db/migrations/V9__note_types_cards_and_pronunciation.sql` |
| 2 | Shared contracts: note types, card schema, item/set/review/action/settings/import schemas, pronunciation schema | `src/shared/vocabulary/*`, `src/shared/dictionary/pronunciation-schema.ts` |
| 3 | Server: card repository and card sync, review queue, ratings, card actions and undo on cards, sets/stats/generator/import on cards, note type rules, settings accent, pronunciation module and route | `src/server/modules/vocabulary/**`, `src/server/modules/pronunciation/*`, `src/server/app.ts` |
| 4 | Client: pronunciation buttons and audio-first speak, review card per template with typing diff, note type picker in add/edit, deck default note type, Browse Cards/Words toggle, settings accent, export/import with `#notetype column` | `src/client/features/vocabulary/**`, `src/client/features/dictionary/**` |
| 5 | Tests, docs, unslop pass, gates | tests beside code, `docs/`, `e2e/` |

## Acceptance

See the contract's acceptance criteria 1–6. Gates: `pnpm typecheck`, `pnpm lint`,
`pnpm test`, `pnpm build`, `pnpm exec knip`. Database backed up before V9.

## Risks

- A query still reading moved item columns: V9 drops them, so it fails in tests.
- The Free Dictionary API is down or slow: 3 s timeout, misses cached for a day,
  TTS fallback, and lookups never block saving or studying.

## Changes after delivery (2026-12-07)

Decided with the user after trying the feature; the requirements docs describe the result.

- The Free Dictionary API's audio files return 404, so recordings now come from
  Wikimedia Commons (`En-uk-<word>.ogg`, `En-us-<word>.ogg`); the API still gives the IPA.
- No auto-speak, preferred accent, R / Shift+R shortcut or hover tooltip: the UK and US
  buttons are the only way to hear a word. `User.autoSpeak` is dropped in V9.
- No two-way note types: a word has exactly one card, and the note types are Basic, typing
  and Cloze (labels "Từ → Nghĩa", "Gõ từ tiếng Anh", "Điền từ vào câu"). Anki's reversed
  types import as Basic. Browse lists words only.
