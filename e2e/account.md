# Test accounts

Local database only. Source of truth: `e2e/test-accounts.ts`.

| Tier | Login | Email | Password |
|---|---|---|---|
| Free | `e2e_free` | `e2e-free@test.invalid` | `e2e-pass-123` |
| Pro | `e2e_pro` | `e2e-pro@test.invalid` | `e2e-pass-123` |

- Create or recreate them: `pnpm db:seed-test-accounts`. Each account gets 28 sample words
  in 3 decks (Mặc định, Travel, Work), from `e2e/test-vocabulary.ts`: new, learning, review
  and relearning cards, some due or overdue today, lapsed words, a suspended word, cloze and
  typing note types. Enough for every AI quiz filter (12 learned, 6 fading, 5 lapsed, 13 recent).
- `pnpm test` deletes every `@test.invalid` user, and `pnpm test:e2e` recreates the accounts
  without words. Run the seed again afterwards.
