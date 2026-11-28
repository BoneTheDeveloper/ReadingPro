# AI deck generator: verification

Checked on 2026-11-28 on branch `bone/feat/ai-deck-generator` (stacked on
`bone/feat/anki-style-decks`), local database at V7, with the seeded Pro and Free
test accounts in headless Chromium. The real model (`openai/gpt-4o-mini` through the
AI gateway) was used for the manual runs; automated tests mock it.

Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm exec knip`
and `pnpm test:e2e` pass.

| # | Acceptance criterion | Observed |
|---|---|---|
| 1 | 1–5 groups, every word exactly once | 20 words came back as 4 groups of 5, 4, 6 and 5. Refs the model drops or invents are handled by `normalizeGroups` (tests). |
| 2 | Missing sentences filled with the term and Vietnamese; existing unchanged | 19 of 19 words without a sentence got one containing the term; `harbour` kept its own. |
| 3 | Confirm creates `Parent::Group`, moves words, saves examples in one transaction | `Everyday::…` sets created with 20 words; tests cover reuse, ownership rejection and no overwrite. |
| 4 | Free gets `plan.pro_required`; one unit per preview, before the call | API returned `plan.pro_required` for Free; the dialog went from 30/30 to 29/30. |
| 5 | Review shows the example, its translation and a cloze front | Seen: "The ____ opened for our boarding." and the Vietnamese line on the back. |

## Departures from the plan

- The model answers with one entry per word naming its group, not words nested in
  groups. The nested shape dropped the word that had a sentence in every real run;
  the flat shape placed all 20 words in 5 of 5 runs. The preview API is as planned.
- Every word asks for an example; the server discards the ones it does not need.
- Words are referred to by number in the prompt, not by id.
- `POST /generate` (confirm) also requires Pro.
- The server error handler now keeps the `reason` of a named 5xx error, so
  `ai.generation_failed` reaches the client. Message and details stay generic.

## Limits

- An example that does not contain its term (for instance an irregular form) is
  discarded and that word gets none. Seen once in an earlier run (18 of 19).
- Example quality is the model's: one Vietnamese line mixed in an English word
  ("bị lost").
