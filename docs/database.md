# Database

The schema lives in `db/migrations/` and is applied by Flyway.

| Command           | What it does                          |
| ----------------- | ------------------------------------- |
| `pnpm db:up`      | Start Postgres and apply migrations   |
| `pnpm db:down`    | Stop it (data is kept)                |
| `pnpm db:down -v` | Stop it and **delete all local data** |
| `pnpm db:migrate` | Apply new migrations                  |
| `pnpm db:info`    | Show which migrations are applied     |

Flyway runs from `db/Dockerfile`, which copies `db/migrations/` into the image;
the scripts rebuild it, so new files are picked up. It always targets the
`postgres` container, never the database in `DATABASE_URL`.

## Change the schema

1. Add a new file `db/migrations/V<next number>__<description>.sql`, for
example `V2__add_passage_language.sql`, with plain Postgres SQL.
2. Run `pnpm db:migrate`.
3. Update the matching `*-repository.ts`. If you changed an enum, also update
`src/shared/enums.ts`; a test checks that they match.

Never edit a migration that has already run; add a new one instead. If the
migration has only ever run on your machine, you can start over with
`pnpm db:down -v && pnpm db:up`.

## Add a Better Auth plugin

Run the Better Auth CLI at the installed version to
see which columns are missing, then put that SQL in a new migration:

```bash
pnpm dlx auth@1.7.6 generate --config src/server/modules/auth/auth.ts --output auth-diff.sql
```

Never run Better Auth's own `migrate` command.

## Dictionary data

Word lookup reads the `"DictionaryEntry"` table, filled from the OVDP
English-Vietnamese dictionary by Hồ Ngọc Đức (GPLv2). The source archive is
committed in `db/dictionary/`; its origin, license and checksum are in
[`db/dictionary/SOURCE.txt`](../db/dictionary/SOURCE.txt).

| Command | What it does |
| ------- | ------------ |
| `pnpm db:import-dictionary` | Load the dictionary (about 117,000 single-word entries). Safe to run again: it replaces the table in one transaction. |
| `pnpm db:dictionary-coverage` | Print how many words of the sample passages the dictionary resolves (target 90%) |

Run the import once after `pnpm db:up` on a new database. For production, take
a backup with `pg_dump` first, then run the import with `DATABASE_URL` set to
the production database.

Migrating the production database is described in [deploy.md](deploy.md#migrate-the-production-database).
