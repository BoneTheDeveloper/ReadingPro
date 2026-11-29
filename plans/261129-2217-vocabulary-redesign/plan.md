---
title: "Vocabulary redesign: flat decks, global study settings, card actions, Study/Stats/Browse"
description: "Rebuild the Vocabulary area to the 4-screen design with the DB (V8) and API changes it needs, no mock data."
status: completed
priority: P1
effort: 38h
branch: bone/feat/vocabulary-redesign
tags: [vocabulary, fsrs, migration, ui, review]
created: 2026-11-29
---

# Vocabulary redesign

Design source: `Main`, `Study`, `Stats`, `Browse` `.dc.html` (scratchpad artifact). Earlier gap list: `plans/reports/ui-redesign-261129-2115-vocabulary-db-followups.md`. Where those disagree with the decisions below, the decisions win.

## Decisions (closed, do not reopen)

1. Nested decks are removed entirely (column, constraint, tree code, UI). Existing nested decks are flattened to `Parent - Child`, unique per user, numeric suffix (` 2`, ` 3`, ...) on collision. No word is lost (each word already has exactly one `vocabularySetId`). Imported `Parent::Child` deck names use the same flattening (shared helper).
2. Study settings are **global, one set per user**, not per deck (overrides the design's per-deck "Cài đặt"). One "Cài đặt" button on the vocabulary page header; same fields: new per day, max reviews per day, new-card order (saved/random), mix (reviewFirst/newFirst/mixed), level light/normal/deep = desired retention 0.85/0.90/0.95, auto-speak, reset to defaults. Level is stored in the existing `User.desiredRetention` (not duplicated). `VocabularySet.dailyNewLimit` is dropped; V8 copies the default deck's value to the user.
3. Setting a due date on a NEW card makes it a REVIEW card due on that date.
4. Existing features absent from the design stay (AI deck generator, dictionary lookup, duplicate warning, Anki-format import/export, passage source link, keyboard shortcuts). Placement is in phase 6/7/8.

## Assumptions (simplest option consistent with the design)

- A1 Daily limits are user-wide totals across all decks. Studying one deck takes from the same daily allowance. New = first ratings today (`ReviewLog.status = 'NEW'`); reviews = ratings today of cards whose prior status was REVIEW. Learning/relearning cards are never capped.
- A2 "Today" is the user's local day (`User.timezone`, `startOfDayInTimeZone`). REVIEW cards due before next local midnight count as due today; LEARNING/RELEARNING keep `dueAt <= now`.
- A3 Deck-row and study-header counts New / Đang học / Đến hạn are today's limited queue counts (as in Anki), with Đang học = LEARNING + RELEARNING.
- A4 Mix `mixed` spreads new cards evenly through the review list; learning cards always come first in every mode.
- A5 New-card order `random` is `ORDER BY random()` at queue fetch; the client fetches the queue once per session.
- A6 Reset option "restore original position" = order by `createdAt` again (`requeuedAt = NULL`); unchecked puts the card at the end of the new queue (`requeuedAt = now()`). "Reset counts" zeroes `reps`/`lapses`; ReviewLog is kept.
- A7 Set due date on a NEW card: `status = REVIEW`, `stability = max(days, 1)`, `difficulty` = scheduler's initial difficulty for GOOD, `lastReviewAt = now`, `scheduledDays = days`. On studied cards only `dueAt` and `scheduledDays` change.
- A8 Undo exists only in Study (design has none in Browse), is a stack per open session, covers rating, bury, suspend, set due, reset, delete; not edits (design does not push edits to history).
- A9 Bury = `buriedUntil` set to next local midnight; no cleanup job (the timestamp simply expires).
- A10 Grading from Browse writes a normal ReviewLog with `sessionId = NULL`; it counts toward limits and stats.
- A11 Stats are user-wide (no deck filter in design). Study time = sum of `ReviewLog.durationMs` (null = 0; client caps at 600 s). "Nhớ đúng" = share of ratings that are not AGAIN. "Từ mới thêm" = items created today. Calendar first year = year of the user's first ReviewLog.
- A12 Export stays client-side (`lib/export-anki.ts`) from the item list; filename `readingpro-<slug>-YYYY-MM-DD.txt`; user-visible "Anki" wording removed. Import preview (decks Tạo mới/Đã có, duplicate count) is computed client-side from the parsed file plus cached deck and item lists, using the shared normalizers.
- A13 Deck names still may not contain `::` (keeps export/import round-trip lossless); no change to that rule.
- A14 The AI generator now creates flat decks `Parent - Group`; confirm returns the list of affected decks.

## Phases

| # | Phase | Depends on | Effort |
|---|-------|-----------|--------|
| 1 | [DB migration V8](phase-01-db-migration-v8.md) | - | 4h |
| 2 | [Remove nested decks in code](phase-02-flatten-decks-code.md) | 1 | 5h |
| 3 | [Global study settings and queue rules](phase-03-study-settings-and-queue.md) | 2 | 5h |
| 4 | [Card actions and study undo (server)](phase-04-card-actions-and-undo.md) | 3 | 6h |
| 5 | [Statistics endpoint](phase-05-statistics-endpoint.md) | 4 (shares `vocabulary-item-routes.ts`, uses suspended count from 3) | 2h |
| 6 | [Deck list page and dialogs](phase-06-deck-list-page.md) | 3, 4 | 5h |
| 7 | [Study screen](phase-07-study-screen.md) | 4, 6 | 4h |
| 8 | [Browse and Stats screens](phase-08-browse-and-stats-screens.md) | 4, 5, 6 | 5h |
| 9 | [E2E, docs, final gates](phase-09-e2e-and-docs.md) | 1-8 | 2h |

Phases run sequentially (shared files: `review-service.ts`, `vocabulary-item-*`, `set-schema.ts`, `features/vocabulary/api/*`). Phases 1 and 2 must be deployed together: after V8 the old code's `parentId` queries fail.

## Data flow summary

- Deck list: `GET /vocabulary/sets` -> flat sets with today counts (new/learning/due after global limits, excluding suspended and buried) -> deck rows.
- Study: `GET /review/due?setId` -> ordered queue -> `POST /review/sessions/:id/ratings` and card actions with `sessionId` -> each returns `{ card?, undoId }` -> `POST /review/sessions/:id/undo { undoId }` restores the snapshot.
- Browse: `GET /vocabulary` (items with suspended, buriedUntil, reps, lapses, lastReviewAt, setId) -> client filter/sort -> `PATCH /vocabulary/:id` and `POST /vocabulary/:id/{due,reset,suspend,grade}`.
- Stats: `GET /vocabulary/stats?addedPeriod&reviewsPeriod&year` -> today tiles, two bar series, calendar, status counts with suspended.
- Settings: `GET/PATCH /vocabulary/settings` -> `User` columns.

## Acceptance criteria

- V8 applies on a copy of the local DB; per-user word count and ReviewLog count identical before/after; no `parentId` column; every deck name unique per user.
- All four screens render real data; every menu action in the design changes the DB and survives reload.
- Suspended and buried cards never appear in a study queue or deck counts; they show in Browse (suspended styled as in the design).
- Undo after rating restores the card columns exactly, removes the ReviewLog, decrements `cardsReviewed`, and the daily counts return to their previous value.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` pass at every phase boundary; `pnpm test:e2e` passes at the end.

## Rollback

Restore the `pg_dump` taken in phase 1 and revert the branch; there is no down migration (Flyway community). Each phase is one or more commits revertible on its own after phase 2.
