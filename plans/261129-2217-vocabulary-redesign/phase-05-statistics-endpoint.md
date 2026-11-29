# Phase 5: Statistics endpoint

## Requirements
Replace `GET /vocabulary/stats` (`vocabulary-item-routes.ts`, today returns status counts used by the old page) with
`GET /vocabulary/stats?added=m1|m3|y1&reviews=m1|m3|y1&year=YYYY` returning:
- `today: { reviewed, studyMs, correctRate | null, added }` (A11)
- `added`, `reviews`: `{ buckets: [{ start: ISO date, count }], total }` - m1 = 30 days, m3 = 13 weeks, y1 = 12 months, ending today, local tz.
- `calendar: { year, firstYear, days: [{ date, count }] }` (days with count > 0 only).
- `counts: { new, learning, relearning, review, suspended }`.
Derivation is all from existing data: `ReviewLog.reviewedAt/rating/durationMs`, `VocabularyItem.createdAt/status/suspended`. Bucketing in SQL: `date_trunc('day'|'week'|'month', ts AT TIME ZONE $tz)` with `$tz` = `User.timezone` as a bound parameter.

## Files
- New `items/vocabulary-stats-repository.ts`, `items/vocabulary-stats-service.ts` (+ test for bucket filling with zeros and week starting Monday, matching the design calendar).
- Shared: `VocabularyStatsSchema` in `schema.ts` replaced; query schema added.
- `items/vocabulary-item-routes.ts`: only the `/stats` handler line changes (coordinate if phase 4 is in flight; run 5 after 4 if done by one person).
- Client: `api/queries.ts` stats query key gets params.

## Validation
Unit tests; `pnpm typecheck && pnpm lint && pnpm test && pnpm build`; manual: `curl` with session cookie shows sane numbers versus `SELECT count(*) FROM "ReviewLog"`.

## Risks
Week truncation in Postgres is ISO (Monday) - matches design. Missing `durationMs` makes time low (documented A11).

## Rollback
Revert commit.
