import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { requireLocalDatabaseUrl } from "../src/server/lib/database-url.ts";
import { TEST_ACCOUNTS, seedTestAccounts } from "./test-accounts.ts";
import { post, signIn, wordInput } from "./support.ts";

test.beforeEach(async () => {
  await seedTestAccounts();
});

async function withDb<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: requireLocalDatabaseUrl() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/** Puts the words' cards in REVIEW, last reviewed three days ago, as if learned. */
function markLearned(itemIds: string[]): Promise<string[]> {
  return withDb(async (client) => {
    const { rows } = await client.query<{ id: string; itemId: string }>(
      `UPDATE "VocabularyCard" SET "status" = 'REVIEW', "stability" = 5, "difficulty" = 5, "reps" = 3,
         "lastReviewAt" = now() - interval '3 days', "dueAt" = now() + interval '5 days'
       WHERE "itemId" = ANY($1::uuid[]) RETURNING "id", "itemId"`,
      [itemIds],
    );
    const byItem = new Map(rows.map((row) => [row.itemId, row.id]));
    return itemIds.map((id) => byItem.get(id)!);
  });
}

const cardStatus = (cardId: string) =>
  withDb(async (client) => {
    const { rows } = await client.query<{ status: string }>(`SELECT "status" FROM "VocabularyCard" WHERE "id" = $1`, [
      cardId,
    ]);
    return rows[0]?.status;
  });

async function openQuiz(page: Page) {
  await page.goto("/vocabulary");
  await page.getByRole("button", { name: /Ôn tập bằng AI/ }).click();
  return page.getByRole("dialog");
}

/** A quiz as the background workflow leaves it: COMPLETED, with its questions. */
const insertReadyQuiz = (email: string, questions: object[]) =>
  withDb(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO "VocabularyQuiz" ("userId", "filters", "status", "words", "content")
       SELECT "id", '{learned}', 'COMPLETED', '[]', $2::jsonb FROM "User" WHERE "email" = $1 RETURNING "id"`,
      [email, JSON.stringify({ questions })],
    );
    return rows[0]!.id;
  });

test("creating a quiz returns at once and it shows as being written", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.pro);
  const itemIds: string[] = [];
  for (const term of ["gate", "ticket", "oven", "recipe"]) {
    itemIds.push((await post(page, "/api/vocabulary-items", wordInput(term))).id);
  }
  await markLearned(itemIds);

  const dialog = await openQuiz(page);
  // Ready-made defaults: smart, 10 questions, every deck.
  await expect(dialog.getByText("Ôn nhanh · Tất cả các bộ")).toBeVisible();
  await dialog.getByText("Tuỳ chỉnh").click();
  await expect(dialog.getByRole("button", { name: "Thông minh", exact: true })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("group", { name: "Số câu" }).getByRole("button", { name: "5", exact: true }).click();
  await dialog.getByRole("button", { name: "Tạo bài ôn" }).click();
  await expect(page.getByText("Đang soạn bài ôn", { exact: false })).toBeVisible();
  // The row exists before the model answers; whatever it answers, the quiz was saved.
  await expect(dialog.getByRole("list", { name: "Bài ôn của bạn" }).getByRole("listitem")).toHaveCount(1);
});

test("Pro takes a ready quiz, resumes it, and sends a missed word back to relearning", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.pro);
  const words = ["gate", "ticket", "oven", "recipe"];
  const itemIds: string[] = [];
  for (const term of words) itemIds.push((await post(page, "/api/vocabulary-items", wordInput(term))).id);
  const cardIds = await markLearned(itemIds);
  await insertReadyQuiz(
    TEST_ACCOUNTS.pro.email,
    words.slice(0, 2).map((term, i) => ({
      cardId: cardIds[i],
      term,
      type: "meaning",
      stem: term,
      options: [`${term} nghĩa`, "sai một", "sai hai", "sai ba"],
      correctIndex: 0,
      explanationVi: `${term} nghĩa là ${term} nghĩa.`,
    })),
  );

  await page.goto("/vocabulary");
  await expect(page.getByLabel("1 bài ôn sẵn sàng")).toBeVisible();
  let dialog = await openQuiz(page);
  await dialog.getByRole("button", { name: "Làm bài" }).click();
  await expect(page).toHaveURL(/\/vocabulary\/quiz\//);

  // A right answer moves on by itself.
  const saved = page.waitForResponse((r) => r.url().endsWith("/progress") && r.request().method() === "PATCH");
  await page.getByRole("button", { name: /gate nghĩa/ }).click();
  await expect(page.getByText("Chính xác.", { exact: false })).toBeVisible();
  await saved;
  await expect(page.getByRole("heading", { name: "ticket" })).toBeVisible();

  // Leave mid-quiz: the answer so far is kept.
  dialog = await openQuiz(page);
  await expect(dialog.getByText("Đang làm 1/2", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Làm tiếp" }).click();
  await expect(page.getByRole("heading", { name: "ticket" })).toBeVisible();
  await page.keyboard.press("2");
  await expect(page.getByText("Chưa đúng.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Xem kết quả" }).click();

  await expect(page.getByRole("heading", { name: "Đúng 1/2 câu" })).toBeVisible();
  await expect(page.getByRole("button", { name: /ticket/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Xong" }).click();
  await expect(page.getByText("Đã đưa 1 từ vào ôn lại")).toBeVisible();
  await expect(page).toHaveURL(/\/vocabulary$/);

  dialog = await openQuiz(page);
  await expect(dialog.getByText("Đúng 1/2 · đã áp dụng", { exact: false })).toBeVisible();
  expect(await cardStatus(cardIds[1]!)).toBe("RELEARNING");
  expect(await cardStatus(cardIds[0]!)).toBe("REVIEW");
});

test("the quiz needs enough learned words", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.pro);
  await post(page, "/api/vocabulary-items", wordInput("lonely"));

  const dialog = await openQuiz(page);
  await dialog.getByRole("button", { name: "Tạo bài ôn" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Cần ít nhất 4 từ đã học");
});

test("Free users see it is Pro, can try a sample question, and are not blocked", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.free);
  await page.goto("/vocabulary");
  await expect(page.getByRole("button", { name: /Ôn tập bằng AI/ })).toContainText("Pro");

  const dialog = await openQuiz(page);
  await expect(dialog.getByText("AI soạn bài trắc nghiệm", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "delay" }).click();
  await expect(dialog.getByText("là sự trì hoãn", { exact: false })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Xem gói Pro" })).toHaveAttribute("href", "/pricing");
  await expect(dialog.getByRole("button", { name: "Tạo bài ôn" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Để sau" }).click();
  await expect(dialog).toHaveCount(0);
});
