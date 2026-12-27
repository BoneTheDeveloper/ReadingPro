# Architecture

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

## AI calls

Every AI call is one `defineAiTask` declaration in its feature's `*-tasks.ts`
file: the model, system prompt, input prompt, output schema and settings
together. `runAiTask` (or `streamAiTask` for the chat) runs it, and is the only
code that calls a model. To change a prompt or model, edit the declaration and
run its evals.

## AI jobs and tracking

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
can open it; see [account.md](account.md#admin-accounts).
