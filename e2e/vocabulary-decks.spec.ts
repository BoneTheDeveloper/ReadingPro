import { expect, test, type Page } from "@playwright/test";
import { TEST_ACCOUNTS, seedTestAccounts } from "./test-accounts.ts";
import { openStudy, signIn, translateWord } from "./support.ts";

test.beforeEach(async ({ page }) => {
  await seedTestAccounts();
  await signIn(page, TEST_ACCOUNTS.free);
});

async function post(page: Page, path: string, data: object) {
  const response = await page.request.post(path, { data, headers: { origin: "http://localhost:3000" } });
  expect(response.ok()).toBe(true);
  return (await response.json()) as { id: string };
}

const word = (term: string, vocabularySetId?: string) => ({
  term,
  translation: `${term} nghĩa`,
  partofSpeech: "NOUN",
  vocabularySetId,
});

test("a duplicate save warns, then saves a second copy when asked", async ({ page }) => {
  await post(page, "/api/vocabulary", word("harbour"));
  await page.goto("/vocabulary");
  await page.getByRole("button", { name: "Thêm từ" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Từ vựng" }).fill("harbour");
  await dialog.getByRole("textbox", { name: "Nghĩa" }).fill("harbour nghĩa");
  await dialog.getByRole("button", { name: "Thêm", exact: true }).click();

  await expect(dialog.getByRole("alert")).toContainText("Đã có: harbour – harbour nghĩa trong Mặc định");
  await dialog.getByRole("button", { name: "Vẫn lưu" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("harbour", { exact: true })).toHaveCount(2);
});

test("studying a deck includes its subdecks and nothing else", async ({ page }) => {
  const parent = await post(page, "/api/vocabulary-set", { name: "Travel" });
  const child = await post(page, "/api/vocabulary-set", { name: "Airport", parentId: parent.id });
  await post(page, "/api/vocabulary", word("gate", child.id));
  await post(page, "/api/vocabulary", word("ticket", parent.id));
  await post(page, "/api/vocabulary", word("outside"));

  await page.goto("/vocabulary?tab=sets");
  const row = page.getByTestId("deck-row").filter({ has: page.getByRole("button", { name: "Travel", exact: true }) });
  await row.getByRole("link", { name: "Ôn tập" }).click();

  await expect(page.getByText("0 thẻ đến hạn · 2 thẻ mới")).toBeVisible();
});

test("the picked set survives tapping another meaning", async ({ page }) => {
  await post(page, "/api/vocabulary-set", { name: "Picked" });
  await openStudy(page);
  await translateWord(page, "running");
  await page.getByRole("tab", { name: /^run\s*· dạng gốc/ }).click();
  const picker = page.getByLabel("Bộ từ", { exact: true });
  await picker.selectOption({ label: "Picked" });

  await page.getByRole("button", { name: "chạy", exact: true }).first().click();
  await expect(page.getByLabel("Nghĩa sẽ lưu")).toHaveValue("chạy");

  await expect(picker.locator("option:checked")).toHaveText("Picked");
});

test("creating a subset never offers the top-level generator", async ({ page }) => {
  await seedTestAccounts();
  await page.context().clearCookies();
  await signIn(page, TEST_ACCOUNTS.pro);
  await post(page, "/api/vocabulary-set", { name: "Parent" });
  await page.goto("/vocabulary?tab=sets");
  await page.getByRole("button", { name: "Tác vụ cho bộ Parent" }).click();
  await page.getByRole("menuitem", { name: "Thêm bộ con" }).click();

  await expect(page.getByRole("dialog").getByLabel("Tên bộ")).toBeVisible();
  await expect(page.getByRole("dialog").getByLabel("Tự động")).toHaveCount(0);
});
