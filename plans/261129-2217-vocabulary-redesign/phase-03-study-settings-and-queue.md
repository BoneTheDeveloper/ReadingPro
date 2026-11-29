# Phase 3: Global study settings and queue rules

## Requirements
- `GET /vocabulary/settings`, `PATCH /vocabulary/settings` (partial) for `{ dailyNewLimit, dailyReviewLimit, newCardOrder, studyOrder, level, autoSpeak }`. `level` <-> `User.desiredRetention` (light 0.85, normal 0.90, deep 0.95). Defaults (for "Khôi phục mặc định"): 10, 200, saved, reviewFirst, normal, false, exported as a constant.
- Queue (`GET /review/due?setId`) and deck counts obey: A1 user-wide limits, A2 day boundaries, A4 mix, A5 order, A6 `requeuedAt`, and exclude `suspended = true` or `buriedUntil > now`.

## Files and steps
1. `src/shared/vocabulary/settings-schema.ts` (new): `StudySettingsSchema`, `StudySettingsUpdateSchema` (`.partial().refine(non-empty)`), `STUDY_SETTINGS_DEFAULT`, `RETENTION_BY_LEVEL`, `levelFromRetention`.
2. `src/server/modules/user-settings/user-settings-repository.ts`: select new columns; add `updateStudySettings(userId, fields)` (this file stays the only one touching `User` columns, per its header). Export from `index.ts`.
3. `src/server/modules/vocabulary/settings/study-settings-routes.ts` + `study-settings-service.ts` (new, routes -> service -> user-settings repo). Mount in `vocabulary-item-routes.ts` before `/:id` (`.route("/settings", ...)`) or in the module index next to the other vocabulary routes; check `src/server/modules/vocabulary/index.ts` and the app router for the mount pattern.
4. New pure module `src/server/modules/vocabulary/review/study-queue.ts` (+ test): `remainingAllowance(limit, doneToday)`, `orderQueue({ learning, reviews, fresh }, studyOrder)` (A4), `isDueToday(card, now, nextMidnight)`.
5. `review/review-repository.ts`:
   - `listDueCards(userId, now, dueBefore, setId|null)`: `NOT i."suspended" AND (i."buriedUntil" IS NULL OR i."buriedUntil" <= $now)`, LEARNING/RELEARNING `dueAt <= now`, REVIEW `dueAt < dueBefore`.
   - `listNewCards(userId, setId|null, order, limit)`: same exclusions; `ORDER BY COALESCE("requeuedAt","createdAt")` or `random()`.
   - Replace `countNewCardsIntroducedSince` with `countRatingsSince(userId, since)` -> `{ newCount, reviewCount }` user-wide (`status='NEW'` / `status='REVIEW'`).
6. `review/review-service.ts`: build queue = learning + reviews (capped by remaining review allowance) + new (capped by remaining new allowance), ordered by `orderQueue`. `ReviewCard` gains `vocabularySetId` (for auto-speak and deck label). Scheduler: `createScheduler({ desiredRetention, fsrsParams })` from user settings, unchanged signature.
7. `sets/vocabulary-set-service.ts` `loadSets`: per-deck `today: { new, learning, due }` computed from in-memory items with the same exclusions and `isDueToday`, then the user-wide remaining allowance capped per deck (each deck shows min(its available, remaining)). Add `today` to `VocabularySetSchema`; keep `progress` (all statuses, for the delete dialog word count) and `itemCount`.
8. `items/vocabulary-item-repository.ts` `countVocabularyItemsByStatus`: group unsuspended by status plus `suspended` count (used by phase 5).

## Validation
- Unit: `study-queue.test.ts` (each mix, allowance never negative, learning first); `review-service.test.ts` cases: suspended/buried excluded, review cap, new cap shared across two decks, REVIEW due later today included, `requeuedAt` order; settings service rejects unknown level and maps 0.9 <-> normal.
- `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

## Risks
| Risk | L x I | Mitigation |
|---|---|---|
| Deck counts and queue disagree | M x M | both use `study-queue.ts` helpers; test asserting equal counts for the same fixture |
| Timezone edge (DST, invalid tz) | L x M | reuse `startOfDayInTimeZone`; next midnight = start of day of (now + 26h) computed by the same helper, clamped |
| Behaviour change: REVIEW cards due later today now shown | L x L | intended (A2) |

## Rollback
Revert commits; columns from V8 stay unused harmlessly.
