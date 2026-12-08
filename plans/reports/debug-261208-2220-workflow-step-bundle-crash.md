# Workflow step bundle crashes on Vercel

Status: diagnosed and fix validated in an isolated worktree. Not applied to the repository.

## Symptom

`POST /api/passages` returns 202 and saves the passage as `PENDING`. The Vercel
function `/.well-known/workflow/v1/step` then exits at module load:

```
TypeError: ZodLiteral is not a constructor
    at Object.literal (/var/task/index.js:19831:10)
    at Object.<anonymous> (/var/task/index.js:126769:12)
Node.js process exited with exit status: 1.
```

The passage stays `PENDING` forever (production row `6c3a5a42…`), and the quota is already spent.

## Reproduction

```bash
NITRO_PRESET=vercel pnpm build
NODE_ENV=production node -e "require('./.vercel/output/functions/.well-known/workflow/v1/step.func/index.js')"
```

Same error, same line numbers as production. `pnpm build` (node-server preset) does
not produce this bundle, which is why local runs never showed it.

## Root cause

1. The workflow builder bundles all step files into one CJS file with esbuild.
2. The step import graph reaches HTTP and auth code through module index files:
   - `artifact/artifact-generator.ts:4` imports `@/server/modules/passage`, whose
     `index.ts` re-exports `passageRoutes`.
   - `passage/passage-service.ts:1` and `vocabulary/quiz/workflow/steps.ts:5` import
     `@/server/modules/subscription`, whose `index.ts` re-exports `subscriptionRoutes`.
   - Both route files import `require-session.ts`, which imports `auth.ts` and `better-auth`.
3. `better-auth` pulls `zod@4.6.5` into a lazily initialised esbuild wrapper
   (`init_zod`, `init_schemas2`). `@ai-sdk/gateway` uses the same `zod@4.6.5` at top level
   (`z2.literal("text")`, line 126769) but esbuild emits no init call before it. The first
   top-level `init_zod()` is at line 139608, so `ZodLiteral` is still undefined.

Discriminating test: inserting `init_zod();` before the gateway section makes the bundle load.

## Why now

Lockfile versions (`better-auth@1.7.6`, `zod@4.6.5`) are unchanged since September. This
is the first production deploy of the Nitro + Workflow build (`git.deploymentEnabled: false`),
so the latent bundle-order defect never ran before.

## Blast radius

All three workflows share one step bundle: passage processing, artifact generation and the
vocabulary review quiz. All are broken in production.

## Hypotheses checked

| Hypothesis | Result |
|---|---|
| Several zod versions in the bundle cause the crash | Rejected. Gateway and the lazily wrapped copy are both `zod@4.6.5`. Overrides would not change the order. |
| Route and auth code leaking into the step bundle | Confirmed. Removing it makes the bundle load. |
| `pino-pretty` transport fails in the bundle | Only when `NODE_ENV` is not `production`. Vercel sets it, so not an issue there. |
| Dependency upgrade caused it | Rejected. Lockfile unchanged since 2026-09. |

## Validated fix (recommended)

Keep routes out of module `index.ts` files. Only `src/server/app.ts` mounts routes, and an
ESLint override lets that one file import `*-routes` files directly.

- `passage/index.ts`: drop the `passageRoutes` re-export.
- `subscription/index.ts`: drop the `subscriptionRoutes` and `sepayWebhookRoutes` re-exports.
- `app.ts`: import those routes from their `*-routes.ts` files.
- `eslint.config.mjs`: an override for `src/server/app.ts` with
  `group: ["@/server/modules/*/*", "!@/server/modules/*/*-routes"]`.

Results in the worktree: `pnpm lint` and `pnpm typecheck` pass; Vercel build succeeds; the
step bundle drops from 27 MB to 18 MB with no `better-auth` or route code; both
`step.func` and `flow.func` load. No tests import the moved exports.

Rejected alternative: deep imports from steps (`.../passage-service`) also load, but break the
existing `no-restricted-imports` module boundary rule.

## Follow-ups

- Add a check that builds with `NITRO_PRESET=vercel` and `require`s `step.func` and
  `flow.func`, so this class of failure shows up before deploy.
- A passage whose workflow never runs stays `PENDING` with its quota spent. The passage
  failure path also does not refund quota, while the quiz workflow does. This is a product
  decision.
- After the fix, mark passage `6c3a5a42…` as failed or delete it.
- Not yet verified on Vercel: AI Gateway credentials and the model IDs inside the steps,
  because the crash happens before any AI call.
