# Route and API naming review (2026-12-08)

Scope: `src/server/app.ts` mounts and all `*-routes.ts`, plus `src/client/routes.ts`. Reference: the common REST convention of plural-noun collections (Microsoft REST API guidelines, Google AIP-122, JSON:API). It is a widespread convention, not an RFC; the repo has no written API naming rule.

## Backend API

| Mount | Plural collection? | Note |
|---|---|---|
| `/passage` | No | should be `/passages` |
| `/artifact` | No | `POST /artifact/flashcard` and `/question` put the type in the path |
| `/vocabulary` | No (mass noun) | the resource is a word/card: `/vocabulary-items` |
| `/vocabulary-set` | No | `/vocabulary-sets` |
| `/vocabulary-quiz` | No | `/vocabulary-quizzes` |
| `/review` | No | real resource is `/sessions` (plural, correct); `/due` is a query |
| `/word-lookup` | No | `/word-lookups` |
| `/pronunciation` | No | only `GET /?word=`, RPC-like |
| `/translate` | Verb | RPC style, acceptable |
| `/ai-chat` | No | resource is messages: `/chat-messages` |
| `/subscription` | Singleton | singular is correct for a singleton |
| `/webhooks/sepay` | Yes | fine |
| `/auth/*` | Fixed by better-auth | leave |

Nested names are already plural: `/orders`, `/sessions`, `/items`, `/cards`. Only the top level is singular.

Other deviations: action sub-paths (`/cards/:id/grade|suspend|bury|reset|due`, `/:id/retry`, `/:id/apply`, `/sessions/:id/undo`, `/import`, `/checkout`) are verb-style, which is accepted RPC-over-REST practice. Progress is saved with `PUT /:id/progress` in the quiz module but `PATCH /:id/progress` in the artifact module.

## Frontend routes

Lowercase kebab-case, consistent. There is no plural-noun standard for pages: `study`, `review`, `account`, `pricing` are fine as feature names. The one mismatch is `vocabulary/quiz/:id` (nested, singular) against the flat API `/vocabulary-quiz/:id`.

## Recommendation

Do not mass-rename now: it is a breaking change across client calls, e2e tests and the thesis API table, with no external consumer except the SePay webhook (already plural). Write the rule down for new routes, and pick one verb for progress updates (PATCH). Rename only if you want strict compliance; do it as one mechanical pass.

## Unresolved questions

- Is strict plural compliance wanted for the thesis, or is a documented convention enough?
