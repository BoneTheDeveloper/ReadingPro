import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { TEST_ACCOUNTS, seedTestAccounts } from "./test-accounts.ts";
import { openCreateDeck, openStudy, post, signIn, translateWord, wordInput as word } from "./support.ts";

test.beforeEach(async ({ page }) => {
  await seedTestAccounts();
  await signIn(page, TEST_ACCOUNTS.free);
});

const row = (page: Page, name: string) =>
  page.getByTestId("deck-row").filter({ has: page.getByRole("link", { name, exact: true }) });

const menu = async (page: Page, button: string, item: string) => {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.getByRole("menuitem", { name: item }).click();
};

test("a duplicate save warns, then saves a second copy when asked", async ({ page }) => {
  await post(page, "/api/vocabulary-items", word("harbour"));
  await page.goto("/vocabulary");
  await menu(page, "Thêm", "Thêm từ");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Từ", exact: true }).fill("harbour");
  await dialog.getByRole("textbox", { name: "Nghĩa" }).fill("harbour nghĩa");
  await dialog.getByRole("button", { name: "Thêm", exact: true }).click();

  await expect(dialog.getByRole("alert")).toContainText("Đã có: harbour – harbour nghĩa trong Mặc định");
  await dialog.getByRole("button", { name: "Vẫn lưu" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(row(page, "Mặc định")).toContainText("2");
});

test("creates, renames and deletes a deck", async ({ page }) => {
  await page.goto("/vocabulary");
  await openCreateDeck(page);
  await page.getByRole("dialog").getByLabel("Tên bộ").fill("Travel");
  await page.getByRole("dialog").getByRole("button", { name: "Tạo", exact: true }).click();
  await expect(row(page, "Travel")).toBeVisible();

  await menu(page, "Tác vụ cho bộ Travel", "Cài đặt bộ");
  await page.getByRole("dialog").getByLabel("Tên bộ").fill("Mặc định");
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Đã có bộ cùng tên.");
  await page.getByRole("dialog").getByLabel("Tên bộ").fill("Journeys");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(row(page, "Journeys")).toBeVisible();

  await menu(page, "Tác vụ cho bộ Journeys", "Xoá");
  await page.getByRole("dialog").getByRole("button", { name: "Xoá bộ" }).click();
  await expect(row(page, "Journeys")).toHaveCount(0);

});

test("deleting every deck leaves an empty default one", async ({ page }) => {
  await post(page, "/api/vocabulary-items", word("harbour"));
  await page.goto("/vocabulary");
  await expect(row(page, "Mặc định")).toContainText("1");
  await expect(page.getByRole("link", { name: "Học tất cả" })).toHaveCount(0);

  await menu(page, "Tác vụ cho bộ Mặc định", "Xoá");
  await page.getByRole("dialog").getByRole("button", { name: "Xoá bộ" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("deck-row")).toHaveCount(1);
  await expect(row(page, "Mặc định")).not.toContainText("1");
});

test("imports nested deck names as flat ones and exports one deck", async ({ page }) => {
  await page.goto("/vocabulary");
  await menu(page, "Thêm", "Nhập bộ");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Chọn file để nhập").setInputFiles({
    name: "words.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("#separator:tab\n#deck column:3\ngate\tcổng\tTravel::Airport\n"),
  });
  await expect(dialog.getByText("Travel - Airport")).toBeVisible();
  await expect(dialog.getByText("Tạo mới")).toBeVisible();
  await dialog.getByRole("button", { name: "Nhập 1 từ" }).click();
  await expect(row(page, "Travel - Airport")).toContainText("1");

  await menu(page, "Tác vụ cho bộ Travel - Airport", "Xuất bộ");
  const download = page.waitForEvent("download");
  await page.getByRole("dialog").getByRole("button", { name: "Xuất file" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^ReadingPro - Travel - Airport \(\d{2}-\d{2}-\d{4}\)\.txt$/);
  expect(await readFile(await file.path(), "utf8")).toContain("Travel - Airport");
});

test("the picked set survives tapping another meaning", async ({ page }) => {
  await post(page, "/api/vocabulary-sets", { name: "Picked" });
  await openStudy(page);
  await translateWord(page, "running");
  await page.getByRole("tab", { name: /^run\s*· dạng gốc/ }).click();
  const picker = page.getByLabel("Bộ từ", { exact: true });
  await picker.selectOption({ label: "Picked" });

  await page.getByRole("button", { name: "chạy", exact: true }).first().click();
  await expect(page.getByLabel("Nghĩa sẽ lưu")).toHaveValue("chạy");

  await expect(picker.locator("option:checked")).toHaveText("Picked");
});
