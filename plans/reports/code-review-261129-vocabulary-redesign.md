# Code Review: Vocabulary redesign (staged diff)

Scope: `git diff --cached` on bone/feat/vocabulary-redesign (125 files, +5174/-3136). Focus areas read in depth: V8 migration, review-undo-repository, review-service, card-action-service, card-schedule-edits, study-queue/study-day, stats repository, new item routes, review-page.tsx. Browse-detail and stats UI were only skimmed (not reviewed in depth).

Binding user decisions and listed deliberate deviations were respected; none are challenged here.

## Critical
None found.

## High
None confirmed.

## Medium

### M1. Undoing a delete returns 500 if the same word was saved again
`src/server/modules/vocabulary/review/review-undo-repository.ts:75-83`
The restore uses `ON CONFLICT ("id") DO NOTHING`, but `VocabularyItem` also has the unique index `VocabularyItem_userId_term_translation_key` (V1:238). Steps: in a study session, delete "apple/táo", then save "apple/táo" again (from the reader or the add-word dialog in another tab), then press undo. The INSERT throws a unique violation, the transaction aborts, and the user gets a generic 500 instead of `review.undo_conflict`. On the client, `takeLastBack` only clears history for `review.undo*` reasons, so the undo button stays enabled and fails every time.
Fix: use `ON CONFLICT DO NOTHING` (no target) so any conflict returns `rowCount 0`, which leads to `undo_conflict`. Or catch `isUniqueViolation` in `undoForUser` and map it to `review.undo_conflict`. Add a test.

### M2. A deleted word's data stays in ReviewUndo with no time limit when the session is not ended
`review-page.tsx:84-95`, `review-service.ts:endReviewSessionForUser`, V8 `ReviewUndo`
Snapshots are only removed by `deleteUndosOfSession`, and only when the unmount cleanup calls `endReviewSession`. A plain fetch in React cleanup does not run when the tab is closed, the browser crashes, or the page reloads. In those cases the session stays open, and so do its snapshots, including `itemBefore` and the full `logsBefore` history of every "deleted" word. Nothing else ever removes them; the only cascade is from `ReviewSession`. As a result, "Removes the word for good" is not true, the table grows without limit, and a stale open session can still undo a delete days later (`requireOpenSession` only checks `endedAt`).
Fix (pick one or more):
- Send the end request with `navigator.sendBeacon` or `fetch(..., { keepalive: true })` on `pagehide`.
- Treat sessions idle for more than N hours as ended in `requireOpenSession`.
- Run a periodic `DELETE FROM "ReviewUndo" WHERE "createdAt" < now() - interval '1 day'`.

### M3. Deleting a word gives back today's allowance
`card-action-service.ts:deleteCardForUser` together with `review-repository.ts:93-105`
`countRatingsSince` counts `ReviewLog` rows, and `ReviewLog.vocabularyItemId` is `ON DELETE CASCADE`. Deleting a card rated earlier today (with no session, or after the session ended) removes its ratings from today's count. New and review allowances then go up, and the stats history loses those ratings. Rating new cards and then deleting them lets the user exceed `dailyNewLimit`. This is low impact. Note it, or count the limit from a store that is not cascaded, if the limits must be strict.

## Low

### L1. A rating can be applied twice after undo plus a resend
`review-service.ts:undoForUser`. Undo deletes the ReviewLog, so the `clientReviewId` idempotency record is gone. If a slow, retried copy of the original rate request arrives after the undo, it is applied again. The client clears `pendingReviewId` on success, so this only happens on network-level retries. Acceptable. Possible fix: keep a tombstone row, or reject a `clientReviewId` that has a matching undo history.

### L2. Leaving the page while a request is in flight
`review-page.tsx:84-95`. The cleanup ends the session while a rate or putAside call may still be pending. Because of the session lock ordering, the server either applies the rating before the end or rejects it with `session_ended`, which then toasts on a page that is already unmounted. No data corruption. Fine as is.

### L3. Stats sum can overflow int
`vocabulary-stats-repository.ts:21`. `SUM("durationMs")::int` overflows past about 24.8 days per day bucket. This cannot happen when durations are capped by `MAX_DURATION_MS`, but only if the server also clamps `durationMs`. Check that `ReviewRatingInput` has a max. Otherwise cast to `bigint` or `float8`.

## Verified OK (risk calibration)
- **Lock ordering:** session then card, the same in `applyRating`, `act`, `deleteCardForUser` and `undoForUser`. No deadlock found.
- **Idempotent rating:** the pre-check plus the unique-violation fallback is correct, and a `clientReviewId` owned by another user returns not_found.
- **Stacked undo:** restoring the snapshot's `updatedAt` matches the earlier undo's `itemUpdatedAt`. `findLatestUndo` together with the stale check stops a double undo. No `updatedAt` trigger exists that would break it.
- **Ownership:** every new route uses `c.var.user.id`. The snapshot insert filters by `userId`. Undo is reachable only through a locked session the user owns.
- **Migration:** `desiredRetention` is DOUBLE PRECISION, so the `IN (0.85, 0.9, 0.95)` CHECK compares correctly after the CASE update. The rename loop checks for clashes against all of the user's decks, including decks not yet lifted, and the new unique index is created after the loop.
- **FSRS invariant:** `setDueDate` on a NEW card sets `stability >= 1` and `lastReviewAt`, as the binding decision requires. A reset restores a blank state.
- **Strict mode:** `session.current` is null during the dev double-mount cleanup, so no stray end call is made. `inFlight` ref blocks double submit.

## Recommended actions
1. M1: map the restore conflict to `undo_conflict` and add a test.
2. M2: end the session on `pagehide` with keepalive, and add an expiry for ReviewUndo.
3. M3 and L3: decide whether this needs a fix, or document it.

## Unresolved questions
- Is the deck name column limit 60 everywhere (schema and `deck-name.ts`)? The migration truncates to 60.
- browse-detail.tsx and stats-page.tsx were not reviewed in depth.
