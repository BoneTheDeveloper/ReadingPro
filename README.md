# Reading Pro

A study workspace for English learners: bring in a passage from any source, read it in a
focused reader, check comprehension with AI-generated artifacts, capture vocabulary in
context, and review it later.

## Why this exists

Learners collect reading material in many formats (articles, PDFs, YouTube talks) but lose
the study loop: understanding checks, word meaning in context, and repetition. Reading Pro
keeps a passage and everything derived from it — questions, chat, saved words — in one
owned workspace.

## What it does


| Area                                                                          | Capability                                                                        |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Content import](docs/Requirements/epic-01-content-import.md)                 | Paste text, upload a PDF, or bring a YouTube link in as a passage                 |
| [Study &amp; comprehension](docs/Requirements/epic-02-study-comprehension.md) | Generate comprehension questions and flashcards over a passage                    |
| [Passage chat](docs/Requirements/epic-03-passage-chat.md)                     | Ask a tutor grounded in the passage you are reading                               |
| [Vocabulary capture](docs/Requirements/epic-04-vocabulary-capture.md)         | Look words up in a built-in dictionary while reading (AI meaning in context on Pro), then save them with their context |
| [Memorization &amp; review](docs/Requirements/epic-05-memorization-review.md) | Group saved words into sets, exchange them with Anki, review them on an FSRS spaced-repetition schedule and follow the statistics |
| [Subscription &amp; plans](docs/Requirements/epic-06-subscription-plans.md)   | Free and Pro tiers, per-feature limits that reset each cycle, upgrading by bank transfer |


## Tech stack

- **Web:** React Router (SPA) · Vite · React · TypeScript · Tailwind CSS · shadcn/ui · TanStack Query
- **API:** Hono on Nitro · Workflow SDK for background jobs · Vercel AI SDK
- **Data:** PostgreSQL with raw SQL (`pg`) · Flyway migrations · Docker for local development
- **Auth:** Better Auth (Google sign-in, or username/email + password with an emailed OTP)
- **Deploy:** Vercel · pnpm

## How the code is organized

```
src/client/    React app (pages, features, UI components)
src/server/    API: one module per feature (passage, artifact, chat, vocabulary, ...)
src/shared/    types and schemas used by both sides
db/migrations/ the database schema, as Flyway SQL migrations
```

Each server module follows the same layers: `*-routes.ts` handles HTTP,
`*-service.ts` holds the business rules, and `*-repository.ts` is the only place
with SQL. Client and server code only share `src/shared/`.

A module's `index.ts` exports only what other modules call; it never exports
routes. `src/server/app.ts` imports each `*-routes.ts` file directly, and lint
enforces both rules. This keeps auth and HTTP code out of the workflow step
bundle, which crashes on Vercel when they get in.

Every AI call is one `defineAiTask` declaration in its feature's `*-tasks.ts`
file: the model, system prompt, input prompt, output schema and settings
together. `runAiTask` (or `streamAiTask` for the chat) runs it, and is the only
code that calls a model. To change a prompt or model, edit the declaration and
run its evals.

AI work that runs in a workflow (passage processing, artifact generation,
review quizzes) is tracked by the `ai-job` module. Each run is an `AiJob` row
with its status, error code and attempt number. A failed run gives the quota
unit back once, unless the user caused the error. Each model call is an
`AiCall` row with latency, tokens and outcome, and no user content. Chat answers
and word lookups have no job, so their rows stand alone. `release` is the git
commit of the Vercel deployment, which tells which prompt and schema ran. A job still
open after 30 minutes is marked failed the next time the user lists their items.

`/admin/ai` shows these rows across all users for the last 24 hours, 7 days or
30 days. It lists calls, errors, timeouts, latency and tokens per feature and
model, job outcomes, and recent failures with their error codes. Only admins
can open it. The app has no way to make an admin: an "AdminUser" row is added
only by `scripts/admin.ts`, which needs database access.

```bash
pnpm admin list
pnpm admin grant <email or username>          # an existing account with a verified email
pnpm admin create <email> <username> [name]   # a new account; prints its password once
pnpm admin revoke <email or username>
```

Locally, `pnpm db:seed-test-accounts` also creates a ready-made admin, `manual_admin`.

For production, point it at the production database. A write to any database
that is not local also needs `--yes`:

```bash
node --env-file=.env.prod scripts/admin.ts grant someone@example.com --yes
```

## Getting started

**1. Install and configure**

```bash
pnpm install
cp .env.example .env
```

In `.env`, the `POSTGRES_*` variables configure the local database container
(`docker-compose.yml` reads them). The app connects to `DATABASE_URL` when it is
set; without it, the app builds the local URL from the `POSTGRES_*` values.

**2. Start the database**

```bash
pnpm db:up                  # starts Postgres, then Flyway creates the tables
pnpm db:import-dictionary   # once: loads the English-Vietnamese dictionary
```

`docker compose up -d` does the same: it starts the `postgres` service, and
the `flyway` service applies the migrations and exits.

**3. Run the app** in two terminals:

```bash
pnpm dev:api      # API on http://localhost:3001
pnpm dev:web      # web app on http://localhost:3000
```

Open [**http://localhost:3000**](http://localhost:3000). Always use port 3000: it forwards `/api` to the
API, and sign-in only works on this address.

After a reboot, run `pnpm db:up` again before starting the app. Your data is kept.

**Email for sign-up codes.** Password sign-up needs a password of at least 8
characters with a digit (rules in `src/shared/auth/credential-rules.ts`, used by
both the form and the server). It emails a 6-digit code (valid 5 minutes) that
the user must enter before the account can sign in. "Quên mật khẩu"
(`/forgot-password`) emails a code the same way to set a new password; a
Google-only user can use it to add a password. Set the
`SMTP_*` and `MAIL_FROM` variables in `.env` to send real email (for Gmail, use
`smtp.gmail.com`, port 587 and an
[app password](https://support.google.com/accounts/answer/185833)). Without
`SMTP_HOST`, local development prints the code in the `pnpm dev:api` log
instead; production refuses to sign anyone up until SMTP is set.

## Database and migrations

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

**To change the schema:**

1. Add a new file `db/migrations/V<next number>__<description>.sql`, for
example `V2__add_passage_language.sql`, with plain Postgres SQL.
2. Run `pnpm db:migrate`.
3. Update the matching `*-repository.ts`. If you changed an enum, also update
`src/shared/enums.ts`; a test checks that they match.

Never edit a migration that has already run; add a new one instead. If the
migration has only ever run on your machine, you can start over with
`pnpm db:down -v && pnpm db:up`.

**New Better Auth plugin?** Run the Better Auth CLI at the installed version to
see which columns are missing, then put that SQL in a new migration:

```bash
pnpm dlx auth@1.7.6 generate --config src/server/modules/auth/auth.ts --output auth-diff.sql
```

Never run Better Auth's own `migrate` command.

### Dictionary data

Word lookup reads the `"DictionaryEntry"` table, filled from the OVDP
English-Vietnamese dictionary by Hồ Ngọc Đức (GPLv2). The source archive is
committed in `db/dictionary/`; its origin, license and checksum are in
[`db/dictionary/SOURCE.txt`](db/dictionary/SOURCE.txt).

| Command | What it does |
| ------- | ------------ |
| `pnpm db:import-dictionary` | Load the dictionary (about 117,000 single-word entries). Safe to run again: it replaces the table in one transaction. |
| `pnpm db:dictionary-coverage` | Print how many words of the sample passages the dictionary resolves (target 90%) |

Run the import once after `pnpm db:up` on a new database. For production, take
a backup with `pg_dump` first, then run the import with `DATABASE_URL` set to
the production database.

## Tests and checks

```bash
pnpm test         # integration tests (needs the local database running)
pnpm typecheck
pnpm lint
pnpm check:workflow-bundle   # Vercel build, then loads the workflow step and flow bundles
```

**AI evals** run the app's real prompts against hand-written cases, one JSON
file per case, using [Evalite](https://v1.evalite.dev/). Code checks and an LLM
judge score each output, one score per criterion with its reason. Evals call
real models through AI Gateway, so they need `AI_GATEWAY_API_KEY` and cost
money. They need no database and are not part of `pnpm test`.

The cases are written out for review in [`docs/eval/`](docs/eval/), one page per
feature. The JSON files are what runs, so a case changed there must be changed
in its JSON file too.

| Suite | Cases | Judged by |
|---|---|---|
| `evals/passage` | 11 | CEFR simplicity, fluency, faithfulness, tone, task requirements |
| `evals/artifact` | 5 question sets, 5 flashcard decks | answer correctness, single correct answer; card meaning correctness |
| `evals/quiz` | 5 word lists | answer correctness, single correct answer |
| `evals/translate` | 15 words | code only: meaning, lemma and part-of-speech accuracy |
| `evals/chat` | 5 questions | faithfulness, answer relevancy, language match |

```bash
pnpm eval                                        # every suite
pnpm eval:ui                                     # every suite, then browse on http://localhost:3006
pnpm exec evalite run evals/chat                 # one suite
EVAL_CASE=en-short-no-padding pnpm eval          # one case, or several separated by commas
EVAL_TRIALS=3 pnpm eval                          # three samples of every case
EVAL_JUDGE_MODEL=anthropic/claude-sonnet-5.5 pnpm eval # a stricter judge, about 14 times the price
EVAL_NO_CACHE=1 pnpm eval                        # ignore the cache and pay for every call
```

A suite can hold several prompts. Each one runs on every case, shows up as its
own variant in the UI, and the terminal prints a table of passes per prompt.

Answers are cached in `evals/.evalite.db`, next to the run history:

- The repeats of one run (`EVAL_TRIALS=3`) are different samples.
- Running the same command again returns those same samples, for free. Only a
  changed prompt, model or setting calls the model, so a new variant costs only
  its own calls.
- `EVAL_NO_CACHE=1` samples everything again, judge included. Use it to check
  that a result was not luck before adopting a prompt. Its answers are not
  reused by later runs.

The routine after changing a prompt or model:

1. Add it as a variant (`evals/passage/variants.ts`, or the `variants` list in
   a suite's `*.eval.ts`). Each variant runs every case. Its `instructions` can
   be a function that edits the prompt the app built for that case. Name it
   after the one thing it changes (`drop channel talk`, `haiku-5.5`); `app` is
   always what users get today.
2. Run once while working, and with `EVAL_TRIALS=3` before choosing a setup.
   Confirm the choice with `EVAL_NO_CACHE=1 EVAL_TRIALS=3`.
3. Compare scores, cost and time. Each case has time and cost columns, and the
   terminal prints one summary line per variant.
4. Open the failed cases and read the reasons before deciding. The judge can be
   wrong.
5. When the app produces a bad output, write a new case for it by hand, without
   user data.

Every model call is traced with its prompt, output, tokens and time. Runs are
kept in `evals/.evalite.db` (not committed), and the UI's History tab compares a
run with earlier ones. A cached call shows its original cost marked `(cached)`.

Evalite is archived and pinned at `1.0.0-beta.16`. Cases, checks and judges do
not import it (only `evals/lib/suite.ts` and `evals/lib/usage.ts` do), so they
can move to another runner.

Tests use the local database and only refuse to run when `DATABASE_URL` is not
on `localhost`. The word-lookup tests read the imported dictionary, so run
`pnpm db:import-dictionary` once before the first `pnpm test`.

**Browser tests** (Playwright, headless Chromium):

```bash
pnpm test:e2e:install   # once: downloads the headless Chromium shell
pnpm test:e2e           # reuses running dev servers, or starts and stops them
```

They sign in with their own accounts (`@test.invalid`), which each test recreates
and `pnpm test` deletes. To check the app by hand, run `pnpm db:seed-test-accounts`:
it creates separate FREE, PRO and admin accounts (`@manual.invalid`, password
`e2e-pass-123`) that no test command touches. Running it again keeps them as they
are; `--reset` recreates them. Both commands refuse a database that is not on
`localhost`. Code lives in `e2e/`, the accounts in `e2e/test-accounts.ts`. Each test creates its own throwaway users and deletes them, so
your own data is not touched.

## Build and deploy

```bash
pnpm build        # builds the web app and the API into .output
pnpm start        # runs the production build on port 3000
```

Vercel deploys from GitHub (`BoneTheDeveloper/ReadingPro`): a push to `main`
goes to production, and a push to any other branch gets a preview deployment.
Migrate the production database before merging a change that needs a new
migration.

**Migrating the production database** is a manual step:

1. Back up first: `pg_dump "<production url>" > backup.sql`
2. Apply the migrations:
   ```bash
    docker build -t readingpro-flyway db
    docker run --rm readingpro-flyway \
      -url="jdbc:postgresql://<host>:5432/<db>?sslmode=require" \
      -user=<user> -password=<password> migrate
   ```



&nbsp;