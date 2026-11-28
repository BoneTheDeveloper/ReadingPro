---
title: "Anki-style decks, duplicates, export and review screen"
description: "Nested vocabulary decks, warn-but-allow duplicates, deck picker on save, Anki export, and a richer review screen."
status: in-progress
priority: P1
effort: 5d
branch: bone/feat/anki-style-decks
tags: [feature, database, backend, frontend]
blockedBy: []
blocks: [261128-2148-ai-deck-generator]
created: 2026-11-28
---

# Anki-style decks, duplicates, export and review screen

## Overview

The vocabulary module already matches Anki on scheduling (FSRS, four ratings,
per-set daily new limit). This plan makes the data model and UI closer to Anki:
decks nest, duplicates are warned about instead of merged, the user picks the
deck when saving, words export in a format Anki imports directly, and the review
screen gets counters, shortcuts and a cloze front.

Research: [research report](../reports/research-261128-2059-vocabulary-sets-review-ux.md)

Follow-up: [AI deck generator](../261128-2148-ai-deck-generator/plan.md) replaces the "Tự động" generator after phases 1–4.

## Contract

- **Outcome:** A learner builds a deck tree (`IELTS::Unit 1`), saves a word into
  a chosen deck (the last-used deck is preselected), is warned when the same word
  and meaning already exist but can still save it, studies any deck together with
  its subdecks, exports words as an Anki-ready file and imports the same format
  (including Anki's own plain-text export), and reviews with
  New/Learning/Due counters, keyboard shortcuts and a cloze front.
- **Constraints:** One forward-only Flyway migration (`V6`), with the database
  backed up before it runs. Scheduling stays on the word (one word = one card).
  The default deck stays undeletable, like Anki's "Default". Existing error
  envelope, `validate()` and `requireSession` patterns, `@/` alias and
  client/server/shared boundaries stay. Every phase leaves `pnpm typecheck`,
  `pnpm lint`, `pnpm test`, `pnpm build` and `pnpm exec knip` green.
- **Non-goals:** Note → multi-card split (reverse or two-way cards), custom
  fields and card templates, tags, filtered decks, `.apkg` import or export,
  importing review schedules, daily review cap, bury/suspend/leech, add-ons, offline sync.
- **Acceptance criteria:**
  1. A deck can be created under another deck, renamed, moved (cycles rejected)
     and deleted. The deck list shows the tree with New/Learning/Due counts that
     include subdecks.
  2. `/review?setId=X` serves the due and new cards of X and all its
     descendants. Each deck's own daily new limit applies, and X's limit caps the
     total.
  3. Saving a word that matches an existing term and meaning returns
     `vocabulary.duplicate` with the existing items. Re-sending with
     `allowDuplicate: true` creates a second, separately scheduled item. Editing
     into a duplicate is allowed.
  4. The reader save form and the "Thêm từ" dialog both have a deck picker that
     defaults to the last deck used.
  5. "Xuất" downloads a file that Anki imports without a mapping step
     (Basic note type, deck column as `Parent::Child`).
  6. The word list search box and pagination filter and page the list.
  7. The review screen shows the three counters, supports Space/Enter and 1–4,
     shows the context sentence with the word blanked on the front when one
     exists, can speak the word, and ends with a per-rating summary.
  8. "Nhập" accepts the file "Xuất" produced and restores the same words and deck
     tree; it also imports a Basic-note plain-text export from Anki desktop. It
     previews rows, skips or allows duplicates as chosen, and reports what it created.

## Decisions

| Decision | Choice | Source |
|---|---|---|
| Duplicate handling | Warn, allow saving | User answer |
| Deck picker on save | Yes, remember last deck | User answer |
| Export format | Anki-ready first | User answer ("giống anki trước") |
| Daily review cap | Not now | User answer |
| Deleting a deck with subdecks | Like Anki: delete the deck, its subdecks and their words after a confirmation that shows the word count | User answer (validation 1) |
| Default deck | Keep as fallback, undeletable, hidden in the list when empty | User answer (validation 1) |
| `savedCount` | Dropped in V6 | User answer (validation 1) |
| Import rows over limits | Skip and report with line number | User answer (validation 1) |

## Phases

| # | Phase | Effort | Depends on | Status |
|---|---|---|---|---|
| 1 | [Schema migration](phase-01-schema-migration.md) | 2h | — | completed |
| 2 | [Deck tree API and review scope](phase-02-deck-tree-api.md) | 6h | 1 | completed |
| 3 | [Duplicate warning and deck on save](phase-03-duplicates-and-save-target.md) | 4h | 1 | completed |
| 4 | [Deck tree UI, save forms, list fixes](phase-04-deck-ui-and-list.md) | 8h | 2, 3 | completed |
| 5 | [Anki export](phase-05-anki-export.md) | 2h | 2 | completed |
| 6 | [Review screen](phase-06-review-screen.md) | 6h | 2 | completed |
| 7 | [Docs and end-to-end check](phase-07-docs-and-verify.md) | 2h | 4, 5, 6, 8 | pending |
| 8 | [Import in the export format](phase-08-anki-import.md) | 6h | 2, 3, 5 | completed |

Phases 2 and 3 can run in parallel. Phases 5 and 6 can run in parallel once 2 is
done. Phase 8 follows 5 because the importer must read exactly what the exporter
writes; run it before phase 7. Phase 4 touches the same components as 6 (`vocabulary-page.tsx` header
only), so run 4 before 6 or keep 6 out of the page file.

## Risks

- **Recursive queries slow down list endpoints.** Trees are small per user;
  use one `WITH RECURSIVE` per request, never per deck.
- **Deleting a deck now deletes words.** Irreversible. Mitigation: confirmation
  dialog with the word count, and the default deck can never be deleted.
- **Dropping the unique index changes save semantics for existing clients.**
  The reader form is the only other caller; phase 3 updates it in the same PR.

## Open questions

None.

## Validation Log

### Session 1 — 2026-11-28

**Verification Results**
- Claims checked: 34 (file paths, symbols, indexes, FKs, error codes, scripts, schema limits)
- Verified: 32 | Failed: 1 | Unverified: 1 (Anki import without a mapping step, to be checked manually in phase 5)
- Tier: Full
- Failure: V6 dropped `VocabularySet_userId_name_key`, but `upsertDefaultSet`
  (`vocabulary-set-repository.ts:30`) uses `ON CONFLICT ("userId","name")`, and an
  expression index cannot be an ON CONFLICT target. Fixed with a
  `NULLS NOT DISTINCT` index and an updated conflict target (phase 1).
- Note: `TermSchema`/`TranslationSchema` are not exported; phase 8 now exports them.

**Questions and answers**
1. Unique index fix: the user asked whether the default deck is actually needed. Research showed that Anki keeps a hidden, undeletable Default deck as a fallback, and in this app it receives reader saves and feeds the generator. Decision: keep it and hide it when empty, with the NULLS NOT DISTINCT fix.
2. Deck delete: the user asked for research. Anki deletes the cards in a deleted deck; folder-style apps (Quizlet classes) keep their content. Here a deck owns its words, so decision: Anki behaviour.
3. `savedCount`: drop it in V6.
4. Import rows over the limits: skip them and report the line numbers.

### Whole-Plan Consistency Sweep
- Removed the COALESCE index and the "keep savedCount" wording; phases 1 and 3 now agree.
- The open question on deck delete is resolved, and the Decisions table is updated.
- No unresolved contradictions.
