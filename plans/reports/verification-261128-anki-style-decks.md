# Anki-style decks: verification

Checked on 2026-11-28 on branch `bone/feat/anki-style-decks`, local database at V6,
with the seeded Pro test account in headless Chromium.

Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test` (197 tests), `pnpm build`,
`pnpm exec knip` and `pnpm test:e2e` (9 tests) pass.

| # | Acceptance criterion | Observed |
|---|---|---|
| 1 | Nest, rename, move, delete; counts include subdecks | Built a 3-level tree; `IELTS` showed 2 new from its subtree. Moved `Work` under `IELTS`. Delete asked "1 bộ con và 1 từ". Cycle moves return `vocabulary_set.cycle` (tests). |
| 2 | Review of a deck includes descendants; its limit caps the total | `/api/review/due?setId=` served parent and child cards; limits covered by `review-service.test.ts`. |
| 3 | Duplicate warns; `allowDuplicate` makes a second item; edit allowed | 409 with the saved copies and their paths, then 201. Tests cover the separate schedule and the edit. |
| 4 | Both save forms have a deck picker with the last deck | Dialog preselected `IELTS::Work` after reload; the reader form showed the same. |
| 5 | Export imports into Anki without mapping | Anki's own importer (Python package `anki` 26.09.4, empty collection) detected tab, HTML, Basic, deck and tags columns and created `IELTS::Unit 1`. |
| 6 | Search and pagination | 30 words paged to page 2; searching "chuyến" left only `flight`. |
| 7 | Counters, keys, cloze, speech, summary | 10-card session driven by keyboard only (13 ratings), cloze front and per-rating summary shown. Audio output itself was not heard (headless browser). |
| 8 | Import restores an export and reads an Anki export | Exported, deleted the tree, imported: words, meanings, parts of speech, sentences and paths identical. A package-made Anki export with guid and notetype columns imported 3 words. |

Not checked: the Anki desktop GUI (its importer library was used instead).
