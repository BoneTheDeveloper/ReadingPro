# Phase 1: DB migration V8

## Context
- `db/migrations/V6__nested_decks_and_duplicate_words.sql` added `VocabularySet.parentId`, FK `VocabularySet_parentId_fkey` (ON DELETE CASCADE), index `VocabularySet_parentId_idx`, unique index `VocabularySet_userId_parentId_name_key` (NULLS NOT DISTINCT), check `VocabularySet_default_is_root`.
- `db/migrations/V1__init.sql:134-145` `VocabularySet.dailyNewLimit` (default 10); `V1__init.sql:42-45` `User.desiredRetention` (0.9), `fsrsParams`, `timezone`.
- `VocabularyItem` schedule columns `V1__init.sql:162-175`; `ReviewLog` `V1__init.sql:194-213` (`sessionId` nullable, `durationMs` nullable).

## Requirements
File `db/migrations/V8__flat_decks_study_settings_and_card_actions.sql`, one transaction (Flyway default for Postgres):
1. Flatten: recursive CTE builds each nested set's full path joined with ` - `, truncated to 60 chars (`SET_NAME_MAX`). In a `DO` block, process non-root sets ordered by depth then id; if the name is taken for that user, try `left(name, 60 - len(suffix)) || ' ' || n` for n = 2.. until free; `UPDATE` name. Roots keep their names.
2. `ALTER TABLE "VocabularySet" DROP CONSTRAINT "VocabularySet_default_is_root"`, `DROP INDEX "VocabularySet_userId_parentId_name_key"`, `DROP INDEX "VocabularySet_parentId_idx"`, drop FK, `DROP COLUMN "parentId"`; `CREATE UNIQUE INDEX "VocabularySet_userId_name_key" ON "VocabularySet"("userId","name")`.
3. Global settings on `User`: `"dailyNewLimit" INT NOT NULL DEFAULT 10 CHECK (0..999)`, `"dailyReviewLimit" INT NOT NULL DEFAULT 200 CHECK (0..9999)`, `"newCardOrder" TEXT NOT NULL DEFAULT 'saved' CHECK IN ('saved','random')`, `"studyOrder" TEXT NOT NULL DEFAULT 'reviewFirst' CHECK IN ('reviewFirst','newFirst','mixed')`, `"autoSpeak" BOOLEAN NOT NULL DEFAULT false`. Copy each user's default deck `dailyNewLimit` into `User.dailyNewLimit`. Snap `desiredRetention` to nearest of 0.85/0.90/0.95; add `CHECK ("desiredRetention" IN (0.85, 0.9, 0.95))`. Then `ALTER TABLE "VocabularySet" DROP COLUMN "dailyNewLimit"`.
4. Card flags on `VocabularyItem`: `"suspended" BOOLEAN NOT NULL DEFAULT false`, `"buriedUntil" TIMESTAMPTZ(3)`, `"requeuedAt" TIMESTAMPTZ(3)`. Update the V1 comment intent in a SQL comment: schedule columns are written by the scheduler and by the card-action service only.
5. Undo table:
   ```sql
   CREATE TABLE "ReviewUndo" (
     "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     "sessionId" UUID NOT NULL REFERENCES "ReviewSession"("id") ON DELETE CASCADE,
     "userId" TEXT NOT NULL,
     "vocabularyItemId" UUID NOT NULL,          -- no FK: delete must be undoable
     "action" TEXT NOT NULL CHECK ("action" IN ('rate','bury','suspend','due','reset','delete')),
     "itemBefore" JSONB NOT NULL,               -- full VocabularyItem row before
     "logsBefore" JSONB,                        -- ReviewLog rows, only for delete
     "reviewLogId" UUID,                        -- only for rate
     "itemUpdatedAt" TIMESTAMPTZ(3),            -- updatedAt written by the action; null for delete
     "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
   );
   CREATE INDEX "ReviewUndo_sessionId_createdAt_idx" ON "ReviewUndo"("sessionId","createdAt" DESC);
   ```
6. Index for stats/limits: existing `ReviewLog_userId_reviewedAt_idx` suffices; add `CREATE INDEX "VocabularyItem_userId_createdAt_idx"` for the "added" chart.

## Steps (operator runbook on this machine)
1. Read only the needed keys, never `source .env`: `export PGHOST=127.0.0.1 PGPORT=$(grep -m1 '^POSTGRES_PORT=' .env | cut -d= -f2-)` and likewise `POSTGRES_USER`, `POSTGRES_PASSWORD` (`PGPASSWORD`), `POSTGRES_DB`.
2. Backup: `pg_dump -Fc -f backups/pre-v8-$(date +%Y%m%d-%H%M).dump`.
3. Record pre-counts: `SELECT "userId", count(*) FROM "VocabularyItem" GROUP BY 1`, same for `ReviewLog`, and set count per user.
4. Dry run on a scratch DB: `createdb rp_v8_check && pg_restore -d rp_v8_check <dump>`, run local `flyway -url=jdbc:postgresql://127.0.0.1:$PGPORT/rp_v8_check -user=... -password=... -locations=filesystem:db/migrations migrate`, compare counts, check `SELECT "userId","name",count(*) FROM "VocabularySet" GROUP BY 1,2 HAVING count(*)>1` is empty, inspect renamed names. Drop scratch DB.
5. Only then migrate the real DB with the same flyway command; re-run checks.

## Files
- Create `db/migrations/V8__flat_decks_study_settings_and_card_actions.sql`.

## Validation
- Steps 3-5 checks. `pnpm typecheck` / `pnpm test` unaffected (unit tests mock repositories). Do not start the app between phase 1 and phase 2 against the migrated DB.

## Risks
| Risk | L x I | Mitigation |
|---|---|---|
| Name collision loop / truncation clash | L x M | suffix loop checks existence each try; dry run step 4 |
| Retention CHECK fails on odd stored values | M x H | snap UPDATE runs before ADD CONSTRAINT; use `round(x::numeric,2)` comparisons |
| Old code running after migrate | M x H | deploy with phase 2 |

## Rollback
`pg_restore --clean -d $PGDATABASE backups/pre-v8-*.dump`, then delete the V8 row from `flyway_schema_history` is unnecessary because restore replaces it.
