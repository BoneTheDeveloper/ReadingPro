# Accounts

- [Admin accounts](#admin-accounts), local and production
- [Local test accounts](#local-test-accounts)
- [Sign-up and email codes](#sign-up-and-email-codes)

## Admin accounts

Admins can open `/admin/ai`. Only the `pnpm admin` script can make one; the app cannot.

### Local

Start the database with `pnpm db:up`, then either:

- run `pnpm db:seed-test-accounts` and sign in as `manual_admin` (password below), or
- make an account you already use an admin: `pnpm admin grant <email or username>`.

### Production

1. Save the database URL, once per machine. In the [Neon Console](https://console.neon.tech),
   open the project, click **Connect**, choose the `production` branch and copy the URL. Then run
   this and paste it:

   ```bash
   pnpm admin set-url
   ```

   It checks that the URL connects, then saves it as `DATABASE_URL` in `.env.prod`, which git
   ignores. Run it again whenever the database password changes.

2. Make the admin:

   ```bash
   # Already signed up on the site, with a verified email
   pnpm admin grant <email or username> --remote

   # No account yet: creates one and prints its password once
   pnpm admin create <email> <username> --remote
   ```

   With `create`, use a real email address, so "forgot password" can change the password later.

3. Sign in on the production site and open `/admin/ai`.

### All commands

Without `--remote` they use the local database. Each one prints the database it used.

| Command | What it does |
|---|---|
| `pnpm admin list` | Shows the admins |
| `pnpm admin grant <email or username>` | Makes an existing account an admin |
| `pnpm admin create <email> <username> [name]` | Creates a new admin account |
| `pnpm admin revoke <email or username>` | Removes admin access and keeps the account |
| `pnpm admin set-url` | Saves the production database URL |

## Local test accounts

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

## Sign-up and email codes

Password sign-up needs a password of at least 8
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
