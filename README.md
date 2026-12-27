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

Without email settings, sign-up codes are printed in the `pnpm dev:api` log. To skip
sign-up, use the [ready-made local accounts](docs/account.md#local-test-accounts).

## Documentation

| Page | What it covers |
|---|---|
| [Requirements](docs/Requirements/) | What each feature does, one page per epic |
| [Architecture](docs/architecture.md) | Code layout, module boundaries, how AI calls and jobs work |
| [Database](docs/database.md) | Commands, migrations, dictionary data |
| [Testing](docs/testing.md) | Automated tests, browser tests, checking by hand |
| [AI evals](docs/eval/README.md) | Measuring the quality of AI output |
| [Accounts](docs/account.md) | Admins, local test accounts, sign-up email |
| [Payment](docs/payment.md) | SePay bank transfer (in Vietnamese) |
| [Deploy](docs/deploy.md) | Build, Vercel, production migrations |
| [AGENTS.md](AGENTS.md) | Rules for coding agents: what to run and which page to update |
