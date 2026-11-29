# Phase 4: Card actions and study undo (server)

## Requirements (all owner-scoped: every query has `"userId" = $user`)
| Endpoint | Body | Effect |
|---|---|---|
| `PATCH /vocabulary/:id` | `term?, translation?, partofSpeech?, contextSentence? (nullable), vocabularySetId?` | edit + change deck; target deck must be the user's (`vocabulary_set.not_found`) |
| `POST /vocabulary/:id/due` | `{ days: 0..36500, sessionId? }` | A7 |
| `POST /vocabulary/:id/reset` | `{ restorePosition: boolean, resetCounts: boolean, sessionId? }` | A6, status NEW defaults |
| `POST /vocabulary/:id/suspend` | `{ suspended: boolean, sessionId? }` | flag |
| `POST /vocabulary/:id/bury` | `{ sessionId? }` | `buriedUntil` = next local midnight |
| `POST /vocabulary/:id/grade` | `{ rating, clientReviewId }` | same core as session rating, `sessionId = NULL` (A10) |
| `DELETE /vocabulary/:id` | query `sessionId?` | delete (existing) |
| `POST /review/sessions/:id/ratings` | existing | response adds `undoId` |
| `POST /review/sessions/:id/undo` | `{ undoId }` | restores, returns `{ card: ReviewCard \| null, action }` |

Responses for actions: `{ item: VocabularyItem, undoId: string | null }` (`undoId` only when `sessionId` given).

## FSRS invariants when writing schedule columns outside the scheduler
- Only two writers: `fsrs-scheduler.ts` (`schedule`) and new `card-schedule-edits.ts` (pure, + test) exporting `setDueDate(state, days, now, dueDay, scheduler)` and `resetToNew(state, { resetCounts })`.
- NEW state written by reset equals V1 column defaults: `status NEW, dueAt now, stability 0, difficulty 0, scheduledDays 0, learningSteps 0, lastReviewAt NULL`; `reps/lapses` zeroed only if `resetCounts`.
- Any non-NEW state must have `stability > 0` and `lastReviewAt` not null (else retrievability is undefined). `setDueDate` on NEW applies A7; initial difficulty taken from `schedule(scheduler, emptyState, "GOOD", now).next.difficulty`.
- Test: after each edit, `previewNextDue` returns four finite, ordered dates; reset card schedules identically to a fresh card.

## Undo design
- Each undoable action (rate, bury, suspend, due, reset, delete) with a `sessionId` runs in one transaction: lock session `FOR UPDATE` (owned, not ended, else `review.session_not_found` / `review.session_ended`), lock card `FOR UPDATE`, snapshot full row (`itemColumns()` + new flags) to `itemBefore`, apply, write `itemUpdatedAt` from `RETURNING "updatedAt"`; for delete also snapshot the card's ReviewLog rows into `logsBefore`; for rate store `reviewLogId` (insert log `RETURNING id`).
- Undo transaction: lock session; `SELECT ... FROM "ReviewUndo" WHERE "sessionId"=$1 AND "userId"=$2 ORDER BY "createdAt" DESC LIMIT 1 FOR UPDATE`; if its id != `undoId` -> `review.undo_stale` (409; prevents double-click popping two entries). Lock card; conflict check: card exists with `updatedAt = itemUpdatedAt` (or, for delete, card absent and its deck still exists) else `review.undo_conflict` (409, card was changed elsewhere, e.g. Browse in another tab). Restore every column from `itemBefore` (explicit column list, `updatedAt = now()`); rate: `DELETE FROM "ReviewLog" WHERE id = reviewLogId` and `cardsReviewed = GREATEST(cardsReviewed - 1, 0)`; delete: re-insert item with the same id and its logs. Delete the undo row.
- Daily counters derive from ReviewLog, so removing the log restores new/review allowances automatically. Client restores its local n/l/d from its own history entry.
- `endSession` deletes the session's undo rows in the same statement batch (no unbounded growth); cascade covers deleted sessions.
- Idempotency of rating keeps using `clientReviewId`; a resent rating returns the existing log's undo id (look up by `reviewLogId`).

## Files
- Shared: `src/shared/vocabulary/schema.ts` (update input, action inputs, `VocabularyItemSchema` + `suspended`, `buriedUntil`, `reps`, `lapses`, `scheduledDays`), `review-schema.ts` (undo input/response, `undoId`).
- Server new: `items/card-action-service.ts` (+ test), `review/card-schedule-edits.ts` (+ test), `review/review-undo-repository.ts`, `review/review-undo-service.ts` (+ test).
- Server edit: `items/vocabulary-item-routes.ts`, `items/vocabulary-item-repository.ts` (columns list, `updateVocabularyItem` with set + context, flag/schedule updaters returning `updatedAt`), `review/review-service.ts` (extract `applyRating(tx, userId, card, rating, sessionId|null, clientReviewId, durationMs)` shared by session rating and Browse grade), `review/review-repository.ts` (`insertReviewLog RETURNING id`, `decrementCardsReviewed`, `endSession` clears undo), `review/review-routes.ts`.
- Client: `src/client/lib/api/error-message.ts` add `review.undo_stale`, `review.undo_conflict`.

## Validation
Unit: ownership (other user's card, deck, session -> not_found), each action's columns, undo of each action restores the snapshot exactly, stale and conflict paths, rate undo removes log and decrements counter, concurrent double undo (second gets stale). `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

## Risks
| Risk | L x I | Mitigation |
|---|---|---|
| Undo overwrites a newer edit | M x H | `updatedAt` conflict check |
| Restoring delete with deck removed | L x M | conflict error, toast explains |
| Snapshot drifts from columns after future migrations | L x M | snapshot/restore built from `ITEM_COLUMN_NAMES`, one list |

## Rollback
Revert commits; `ReviewUndo` rows are disposable (`TRUNCATE` safe).
