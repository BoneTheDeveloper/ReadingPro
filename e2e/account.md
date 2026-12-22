# Local accounts

Local database only; the password for all is `e2e-pass-123`. Source of truth: `e2e/test-accounts.ts`.

**For checking by hand.** No test command deletes or resets these.

| Tier | Login | Email |
|---|---|---|
| Free | `manual_free` | `free@manual.invalid` |
| Pro | `manual_pro` | `pro@manual.invalid` |
| Pro, admin (`/admin/ai`) | `manual_admin` | `admin@manual.invalid` |

- `pnpm db:seed-test-accounts` creates the missing ones and keeps the others as they are.
  Add `--reset` to recreate all three; this deletes everything they own.
- Each new account gets 28 sample words in 3 decks (Mặc định, Travel, Work), from
  `e2e/test-vocabulary.ts`: new, learning, review and relearning cards, some due or overdue
  today, lapsed words, a suspended word, cloze and typing note types. Enough for every AI
  quiz filter (12 learned, 6 fading, 5 lapsed, 13 recent).

**For browser tests only.** `e2e_free` and `e2e_pro` (`@test.invalid`) are recreated by
`pnpm test:e2e` and deleted by `pnpm test`. Do not keep data in them.
