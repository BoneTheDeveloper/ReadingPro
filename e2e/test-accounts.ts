// Two separate sets of accounts, on the local database only:
// - TEST_ACCOUNTS belong to the browser tests, which recreate them for every
//   test. Their emails end in @test.invalid, so `pnpm test` deletes them.
// - MANUAL_ACCOUNTS are for checking the app by hand. No test command touches
//   them; only `pnpm db:seed-test-accounts` creates them.
// Relative `.ts` imports only: scripts/seed-test-accounts.ts runs this file
// under plain Node.
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import pg from "pg";
import { requireLocalDatabaseUrl } from "../src/server/lib/database-url.ts";
import { seedTestVocabulary } from "./test-vocabulary.ts";

/** Shared by every account here; local test data only, never a real credential. */
export const TEST_PASSWORD = "e2e-pass-123";

type Account = { login: string; email: string; name: string; tier: "FREE" | "PRO"; admin?: boolean };

export const TEST_ACCOUNTS = {
  free: { login: "e2e_free", email: "e2e-free@test.invalid", name: "E2E Free", tier: "FREE" },
  pro: { login: "e2e_pro", email: "e2e-pro@test.invalid", name: "E2E Pro", tier: "PRO" },
} as const satisfies Record<string, Account>;

export type TestAccount = (typeof TEST_ACCOUNTS)[keyof typeof TEST_ACCOUNTS];

/** Must not end in @test.invalid, which `pnpm test` deletes. */
export const MANUAL_ACCOUNTS: Account[] = [
  { login: "manual_free", email: "free@manual.invalid", name: "Manual Free", tier: "FREE" },
  { login: "manual_pro", email: "pro@manual.invalid", name: "Manual Pro", tier: "PRO" },
  // Can open /admin/ai.
  { login: "manual_admin", email: "admin@manual.invalid", name: "Manual Admin", tier: "PRO", admin: true },
];

/** Every account gets these passages; the first is the newest, so /study opens it. */
const TEST_PASSAGES = [
  {
    title: "Dictionary check",
    content:
      "Every evening she looks after her little brother while their parents work.\n\n" +
      "He was running to the station because the train went early. The children studies were interesting.",
  },
  {
    title: "Second passage",
    content: "The weather was calm, and the boats stayed in the harbour all day.",
  },
] as const;

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Email-verified, with a password, a username and the sample passages. */
async function insertAccount(client: pg.Client, account: Account): Promise<string> {
  const userId = `test-${randomUUID()}`;
  await client.query(
    `INSERT INTO "User" ("id", "name", "email", "emailVerified", "tier", "username", "displayUsername")
     VALUES ($1, $2, $3, true, $4, $5, $5)`,
    [userId, account.name, account.email, account.tier, account.login],
  );
  await client.query(
    `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password")
     VALUES ($1, $2, 'credential', $2, $3)`,
    [randomUUID(), userId, await hashPassword(TEST_PASSWORD)],
  );
  if (account.admin) await client.query(`INSERT INTO "AdminUser" ("userId") VALUES ($1)`, [userId]);
  for (const [index, passage] of TEST_PASSAGES.entries()) {
    await client.query(
      `INSERT INTO "Passage" ("userId", "title", "content", "sourceType", "status", "wordCount", "cefrLevel", "createdAt")
       VALUES ($1, $2, $3, 'TEXT', 'COMPLETED', $4, 'A2', now() - $5 * interval '1 minute')`,
      [userId, passage.title, passage.content, wordCount(passage.content), index],
    );
  }
  return userId;
}

async function inTransaction<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: requireLocalDatabaseUrl() });
  await client.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

/** Deleting a user cascades to everything it owns (lookups, saved words, sessions). */
const deleteAccounts = (client: pg.Client, accounts: readonly Account[]) =>
  client.query(`DELETE FROM "User" WHERE "email" = ANY($1::text[])`, [accounts.map((account) => account.email)]);

/** Recreates the browser tests' accounts from scratch, with empty word lists. */
export async function seedTestAccounts(): Promise<void> {
  await inTransaction(async (client) => {
    const accounts = Object.values(TEST_ACCOUNTS);
    await deleteAccounts(client, accounts);
    for (const account of accounts) await insertAccount(client, account);
  });
}

/**
 * Creates the missing manual accounts, with sample decks and words, and leaves
 * existing ones as they are. `reset` recreates them all. Returns the new logins.
 */
export async function seedManualAccounts({ reset = false } = {}): Promise<string[]> {
  return inTransaction(async (client) => {
    if (reset) await deleteAccounts(client, MANUAL_ACCOUNTS);
    const created: string[] = [];
    for (const account of MANUAL_ACCOUNTS) {
      const { rowCount } = await client.query(`SELECT 1 FROM "User" WHERE "email" = $1`, [account.email]);
      if (rowCount) continue;
      await seedTestVocabulary(client, await insertAccount(client, account));
      created.push(account.login);
    }
    return created;
  });
}
