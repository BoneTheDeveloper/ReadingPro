// The only way to make an admin. The app has no route that writes "AdminUser",
// so admin access needs database access, which is what this script uses.
//
//   pnpm admin list
//   pnpm admin grant <email or username>            existing, email-verified account
//   pnpm admin create <email> <username> [name]     new account, password printed once
//   pnpm admin revoke <email or username>
//
// These use the local database. Add --remote for production, whose URL is
// DATABASE_URL in .env.prod; save or change it with:
//
//   pnpm admin set-url
//
// Without --remote, a DATABASE_URL set some other way still wins over the local
// database; a write to one that is not on this machine then needs --yes.
//
// Relative `.ts` imports only: this runs under plain Node.
import { randomBytes, randomUUID } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { hashPassword } from "better-auth/crypto";
import pg from "pg";
import { resolveDatabaseUrl } from "../src/server/lib/database-url.ts";
import { emailError, normalizeUsername, usernameError } from "../src/shared/auth/credential-rules.ts";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const REMOTE_ENV_FILE = fileURLToPath(new URL("../.env.prod", import.meta.url));
const USAGE = `Usage:
  pnpm admin list
  pnpm admin grant <email or username>
  pnpm admin create <email> <username> [name]
  pnpm admin revoke <email or username>
  pnpm admin set-url    save the production database URL

Add --remote to use the production database instead of the local one.`;

type Found = { id: string; email: string; username: string | null; emailVerified: boolean; isAdmin: boolean };

class UsageError extends Error {}

async function findUser(client: pg.Client, login: string): Promise<Found> {
  const { rows } = await client.query<Found>(
    `SELECT u."id", u."email", u."username", u."emailVerified",
            EXISTS (SELECT 1 FROM "AdminUser" a WHERE a."userId" = u."id") AS "isAdmin"
       FROM "User" u
      WHERE lower(u."email") = lower($1) OR u."username" = lower($2)`,
    [login.trim(), normalizeUsername(login)],
  );
  if (rows.length === 0) throw new UsageError(`No account with email or username "${login}".`);
  return rows[0];
}

const label = (user: { email: string; username: string | null }) =>
  user.username ? `${user.email} (${user.username})` : user.email;

async function list(client: pg.Client): Promise<void> {
  const { rows } = await client.query<{ email: string; username: string | null; grantedAt: Date }>(
    `SELECT u."email", u."username", a."grantedAt"
       FROM "AdminUser" a JOIN "User" u ON u."id" = a."userId"
      ORDER BY a."grantedAt"`,
  );
  if (rows.length === 0) console.log("No admins.");
  for (const row of rows) console.log(`${label(row)}  since ${row.grantedAt.toISOString()}`);
}

async function grant(client: pg.Client, login: string): Promise<void> {
  const user = await findUser(client, login);
  // An unverified email may belong to someone else; only a proven address gets admin.
  if (!user.emailVerified) throw new UsageError(`${label(user)} has not verified their email yet.`);
  if (user.isAdmin) return console.log(`${label(user)} is already an admin.`);
  await client.query(`INSERT INTO "AdminUser" ("userId") VALUES ($1)`, [user.id]);
  console.log(`${label(user)} is now an admin.`);
}

async function revoke(client: pg.Client, login: string): Promise<void> {
  const user = await findUser(client, login);
  const { rowCount } = await client.query(`DELETE FROM "AdminUser" WHERE "userId" = $1`, [user.id]);
  console.log(rowCount ? `${label(user)} is no longer an admin.` : `${label(user)} was not an admin.`);
}

/** A new password account, email already verified, made admin in one transaction. */
async function create(client: pg.Client, email: string, rawUsername: string, name: string): Promise<void> {
  const problem = emailError(email) ?? usernameError(rawUsername);
  if (problem) throw new UsageError(`Invalid input: ${problem}.`);
  const displayUsername = normalizeUsername(rawUsername);
  const username = displayUsername.toLowerCase();
  const { rowCount } = await client.query(
    `SELECT 1 FROM "User" WHERE lower("email") = lower($1) OR "username" = $2`,
    [email, username],
  );
  if (rowCount) throw new UsageError("That email or username is taken. Use `grant` for an existing account.");

  // Printed once; the admin changes it with "forgot password" after signing in.
  const password = randomBytes(18).toString("base64url");
  const userId = randomUUID();
  await client.query("BEGIN");
  try {
    await client.query(
      `INSERT INTO "User" ("id", "name", "email", "emailVerified", "username", "displayUsername")
       VALUES ($1, $2, $3, true, $4, $5)`,
      [userId, name, email.trim(), username, displayUsername],
    );
    await client.query(
      `INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password")
       VALUES ($1, $2, 'credential', $2, $3)`,
      [randomUUID(), userId, await hashPassword(password)],
    );
    await client.query(`INSERT INTO "AdminUser" ("userId") VALUES ($1)`, [userId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  console.log(`Created admin ${email} (${username}).`);
  console.log(`Password (shown once, change it after signing in): ${password}`);
}

function remoteDatabaseUrl(): string {
  const url = existsSync(REMOTE_ENV_FILE) && parseEnv(readFileSync(REMOTE_ENV_FILE, "utf8")).DATABASE_URL;
  if (!url) throw new UsageError("No production database URL saved yet. Run `pnpm admin set-url` first.");
  return url;
}

/** Reads one line without showing it, since the URL holds a password. */
async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const input = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY });
  try {
    return await new Promise<string>((resolve) => {
      input.once("line", resolve);
      input.once("close", () => resolve(""));
    });
  } finally {
    input.close();
    process.stdout.write("\n");
  }
}

/** Saves the production URL in .env.prod, after checking that it connects. */
async function setUrl(): Promise<void> {
  const url = (await askHidden("Paste the production database URL (it stays hidden), then press Enter: ")).trim();
  if (!url) throw new UsageError("Nothing entered; the saved URL is unchanged.");
  if (!/^postgres(ql)?:\/\/[^\s"'`]+$/.test(url) || !URL.canParse(url)) {
    throw new UsageError("That is not a database URL. It should look like postgresql://user:password@host/database");
  }
  const host = new URL(url).hostname;
  if (LOCAL_HOSTS.has(host)) throw new UsageError("That is the local database, which needs no URL: leave out --remote.");

  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 15_000 });
  try {
    await client.connect();
  } catch (error) {
    throw new UsageError(`Could not connect to ${host}, so nothing was saved: ${(error as Error).message}`);
  } finally {
    await client.end().catch(() => {});
  }

  // Keep the file's other variables as they are.
  const current = existsSync(REMOTE_ENV_FILE) ? readFileSync(REMOTE_ENV_FILE, "utf8") : "";
  const others = current.split("\n").filter((line) => !/^\s*(export\s+)?DATABASE_URL\s*=/.test(line));
  writeFileSync(REMOTE_ENV_FILE, [`DATABASE_URL="${url}"`, ...others].join("\n").trimEnd() + "\n", { mode: 0o600 });
  chmodSync(REMOTE_ENV_FILE, 0o600);
  console.log(`Saved ${host} in .env.prod. Try: pnpm admin list --remote`);
}

async function main(): Promise<void> {
  const flags = ["--yes", "--remote"];
  const args = process.argv.slice(2);
  const remote = args.includes("--remote");
  const confirmed = remote || args.includes("--yes");
  const [command, ...rest] = args.filter((arg) => !flags.includes(arg));
  if (!command || rest.some((arg) => arg.startsWith("--"))) throw new UsageError(USAGE);
  if (command === "set-url" && rest.length === 0) return await setUrl();

  const url = remote ? remoteDatabaseUrl() : resolveDatabaseUrl();
  if (!url) throw new UsageError("No database configured: set DATABASE_URL or the POSTGRES_* variables.");
  const host = new URL(url).hostname;
  const local = LOCAL_HOSTS.has(host);
  console.log(`Database: ${host}${local ? " (local)" : " (remote)"}`);

  const writes = command === "grant" || command === "create" || command === "revoke";
  if (writes && !local && !confirmed) {
    throw new UsageError(`"${host}" is not a local database. Run again with --yes to change its admins.`);
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    if (command === "list" && rest.length === 0) return await list(client);
    if (command === "grant" && rest.length === 1) return await grant(client, rest[0]);
    if (command === "revoke" && rest.length === 1) return await revoke(client, rest[0]);
    if (command === "create" && (rest.length === 2 || rest.length === 3)) {
      return await create(client, rest[0], rest[1], rest[2] ?? normalizeUsername(rest[1]));
    }
    throw new UsageError(USAGE);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof UsageError ? error.message : error);
  process.exit(1);
});
