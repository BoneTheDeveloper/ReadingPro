# Guide for coding agents

Start with [README.md](README.md) for setup. Read [docs/architecture.md](docs/architecture.md)
before changing server code.

## Check your change

Always run `pnpm typecheck` and `pnpm lint`. Then run what matches the change:

| You changed | Also run |
|---|---|
| Logic, a service or SQL | `pnpm test <folder>`, then `pnpm test` before finishing |
| A migration in `db/migrations/` | `pnpm db:migrate`, then `pnpm test` |
| A screen | `pnpm test:e2e`, then open the screen and use it |
| A workflow, or what a workflow imports | `pnpm check:workflow-bundle` |
| A prompt, model or output schema | That feature's evals, after the user agrees to the cost |
| The eval code | `pnpm test evals`, then one case with `EVAL_CASE=<id>` |

How to run each one, and how to check the app by hand, is in [docs/testing.md](docs/testing.md).

- Test data goes in the local database only. Never point a test or script at production.
- Before starting a dev server, check ports 3000 and 3001. If one is taken, find out which
  checkout it runs from. Do not switch ports, because sign-in only works on 3000.
- Do not sign in as or reset the `manual_*` accounts in automated tests; the user keeps data in them.
- Report what you ran and what failed. Say so when you skipped a check.

## Update the docs

Each fact has one home. Update that page in the same change as the code, and link to it from
elsewhere instead of repeating it.

| You changed | Update |
|---|---|
| What a feature does, or its options and limits | Its page in `docs/Requirements/` |
| Code layout, module boundaries, how AI calls or jobs work | `docs/architecture.md` |
| Database commands, the migration process, dictionary data | `docs/database.md` |
| How to test | `docs/testing.md`; the table above if the check to run changed |
| An eval case | Its JSON file and its page in `docs/eval/` |
| Eval commands, scorers or conventions | `docs/eval/README.md` |
| Sign-in, admins or test accounts | `docs/account.md` |
| Plans or limits | `docs/Requirements/epic-06-subscription-plans.md` |
| Payment | `docs/payment.md` |
| Build, deploy or production steps | `docs/deploy.md` |
| An environment variable | `.env.example`, with a comment |
| Setup steps, the tech stack or the list of features | `README.md` |

- A refactor or bug fix that changes none of these needs no docs.
- `README.md` says what the app is, how to start it, and where the other pages are. Put
  everything else in `docs/`.
- Correct or delete text that is no longer true. Do not add a note next to it.
- Before you write a command, path or number, check it against the code.
- A new page needs a row in the README's documentation table and one in the table above.
- When a file is renamed or removed, search the docs for its old name.
