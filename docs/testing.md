# Testing

Which check a change needs is listed in [AGENTS.md](../AGENTS.md#check-your-change). This page
explains how each one works.

| Command | Checks | Needs |
|---|---|---|
| `pnpm typecheck` | Types | - |
| `pnpm lint` | Code rules, including the module boundaries | - |
| `pnpm test` | Logic, SQL and services | Local database |
| `pnpm test:e2e` | The main screens in a real browser | Local database, dev servers |
| `pnpm check:workflow-bundle` | Background jobs load after a Vercel build | - |
| `pnpm eval` | Quality of AI output, see [AI evals](eval/README.md) | `AI_GATEWAY_API_KEY`, costs money |

CI runs only lint and the type check. Run the others yourself.

## Unit and integration tests

```bash
pnpm db:up                                   # the tests use the local database
pnpm db:import-dictionary                    # once: the word-lookup tests read it
pnpm test                                    # everything
pnpm test src/server/modules/subscription    # one folder or file
```

- Tests sit next to the code they cover, as `*.test.ts`.
- Even a test that needs no data fails without the database, because the setup checks it first.
- They refuse a `DATABASE_URL` that is not on `localhost`.
- Each test creates its own users and deletes them, so your own data is not touched. A user
  with an `@test.invalid` email is deleted at the start of every run.

## Browser tests

```bash
pnpm test:e2e:install                        # once: downloads the headless Chromium shell
pnpm test:e2e                                # everything
pnpm test:e2e e2e/vocabulary-decks.spec.ts   # one file
```

- They reuse servers already running on ports 3000 and 3001, or start and stop their own.
  With several worktrees, check that the running servers belong to the one you are testing.
- They sign in with their own accounts, which each test recreates.
- The API server they start has no AI Gateway credentials, so the background job of the quiz
  created in `vocabulary-quiz.spec.ts` fails instead of calling the model. A server you started
  yourself keeps them, and that job then costs money.
- After a failure, the screenshot and trace are in `test-results/`.

## Check by hand

1. Run `pnpm db:up` and `pnpm db:seed-test-accounts`.
2. Run `pnpm dev:api` and `pnpm dev:web` in two terminals, then open http://localhost:3000.
   Sign-in does not work on another port.
3. Sign in with a [local test account](account.md#local-test-accounts): Free, Pro or admin.
   They already have words that are due for review.

| To check | Do this |
|---|---|
| Sign-up and password reset | Leave `SMTP_HOST` empty and read the code in the `pnpm dev:api` log |
| Payment | Follow the [mock webhook steps](payment.md#demo-local-với-webhook-giả) |
| Anything that generates with AI | Set `AI_GATEWAY_API_KEY`; each generation costs money |
| A background job that fails or hangs | Locally, run `pnpm workflow:inspect`. On Vercel, open the project's Workflows page and choose Preview or Production |
| AI errors, time and tokens | Sign in as `manual_admin` and open `/admin/ai` |

The expected behavior of each feature is in its [requirements page](Requirements/).
