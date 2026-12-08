import { expect, test, type Page } from "@playwright/test";
import { TEST_ACCOUNTS, seedTestAccounts } from "./test-accounts.ts";
import { post, signIn, wordInput as word } from "./support.ts";

test.beforeEach(async ({ page }) => {
  await seedTestAccounts();
  await signIn(page, TEST_ACCOUNTS.free);
});

const term = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const tool = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const moreAction = async (page: Page, name: string | RegExp) => {
  await tool(page, "Thao tác khác").click();
  await page.getByRole("menuitem", { name }).click();
};

test("rates, undoes, buries, suspends and edits cards", async ({ page }) => {
  for (const name of ["alpha", "bravo", "charlie"]) await post(page, "/api/vocabulary-items", word(name));
  await page.goto("/review");

  await expect(term(page, "alpha")).toBeVisible();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: /Dễ/ }).click();
  await expect(term(page, "bravo")).toBeVisible();
  await tool(page, "Hoàn tác").first().click();
  await expect(term(page, "alpha")).toBeVisible();
  await expect(page.getByLabel("Mới 3")).toBeVisible();

  await tool(page, "Để mai").click();
  await expect(term(page, "bravo")).toBeVisible();
  await moreAction(page, "Tạm hoãn");
  await expect(term(page, "charlie")).toBeVisible();

  await tool(page, "Sửa").click();
  await page.getByRole("textbox", { name: "Nghĩa" }).fill("nghĩa mới");
  await page.getByRole("button", { name: "Lưu & học tiếp" }).click();
  await expect(page.getByText("nghĩa mới")).toBeVisible();

  // The server kept all of it.
  await page.reload();
  await expect(term(page, "alpha")).toHaveCount(0);
  await expect(term(page, "charlie")).toBeVisible();
  await expect(page.getByLabel("Mới 1")).toBeVisible();
});

test("sets a due date, deletes with undo, and sums up the session", async ({ page }) => {
  for (const name of ["alpha", "bravo"]) await post(page, "/api/vocabulary-items", word(name));
  await page.goto("/review");

  await moreAction(page, "Xoá");
  await page.getByRole("alertdialog").getByRole("button", { name: "Xoá" }).click();
  await expect(term(page, "bravo")).toBeVisible();
  await tool(page, "Hoàn tác").first().click();
  await expect(term(page, "alpha")).toBeVisible();

  await moreAction(page, /Sau 3 ngày/);
  await expect(term(page, "bravo")).toBeVisible();
  await page.keyboard.press("Space");
  await page.keyboard.press("4");

  await expect(page.getByRole("heading", { name: /Đã xong/ })).toBeVisible();
});

test("the daily settings change what waits today", async ({ page }) => {
  for (const name of ["alpha", "bravo", "charlie"]) await post(page, "/api/vocabulary-items", word(name));
  await page.goto("/vocabulary");
  await page.getByRole("button", { name: "Cài đặt" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Số từ mới").fill("1");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByTestId("deck-row").getByRole("link", { name: "Học", exact: true }).click();
  await expect(page.getByLabel("Mới 1")).toBeVisible();
});

test("browses, edits and reschedules words, and the statistics follow", async ({ page }) => {
  const deck = await post(page, "/api/vocabulary-sets", { name: "Travel" });
  await post(page, "/api/vocabulary-items", word("gate", deck.id));
  await post(page, "/api/vocabulary-items", word("oven"));
  await page.goto("/vocabulary/browse");

  const list = page.getByRole("region", { name: "Danh sách từ" });
  const detail = page.getByRole("complementary", { name: "Chi tiết từ" });
  await page.getByRole("button", { name: /^Travel/ }).click();
  await expect(list.getByText("oven", { exact: true })).toHaveCount(0);
  await list.getByRole("button", { name: /gate/ }).click();

  await detail.getByLabel("Bộ").selectOption({ label: "Mặc định" });
  await detail.getByRole("button", { name: "Lưu" }).click();
  await expect(list.getByText("Không có từ nào khớp.")).toBeVisible();
  await page.getByRole("button", { name: /^Tất cả từ/ }).click();

  await detail.getByRole("button", { name: "Lịch ôn" }).click();
  await page.getByRole("menuitem", { name: /Sau 1 tuần/ }).click();
  await expect(page.getByRole("button", { name: "Ôn định kỳ 1" })).toBeVisible();

  await detail.getByRole("button", { name: "Đặt lại" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Đặt lại" }).click();
  await expect(page.getByRole("button", { name: "Mới 2", exact: true })).toBeVisible();

  await detail.getByRole("button", { name: "Đánh giá" }).click();
  await page.getByRole("menuitem", { name: /Tốt/ }).click();
  await expect(page.getByRole("button", { name: "Đang học 1" })).toBeVisible();

  await detail.getByRole("button", { name: "Tạm hoãn" }).click();
  await expect(detail.getByText("Thẻ đang tạm hoãn")).toBeVisible();

  await page.goto("/vocabulary/stats");
  await expect(page.getByRole("img", { name: /Tạm hoãn 1/ })).toBeVisible();
  await expect(page.getByRole("img", { name: "Lượt ôn: tổng 1" })).toBeVisible();
  await page.getByRole("group", { name: "Khoảng thời gian của Lượt ôn" }).getByRole("button", { name: "1 năm" }).click();
  await expect(page.getByRole("img", { name: "Lượt ôn: tổng 1" })).toBeVisible();
});

test("a word is one card, and a typing card checks the answer", async ({ page }) => {
  await post(page, "/api/vocabulary-items", word("sun"));
  await post(page, "/api/vocabulary-items", { ...word("moon"), noteType: "basic_typing" });
  await page.goto("/review");
  await expect(page.getByLabel("Mới 2")).toBeVisible();

  await expect(term(page, "sun")).toBeVisible();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: /Tốt/ }).click();

  await page.getByRole("textbox", { name: "Gõ từ tiếng Anh" }).fill("mon");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("So sánh câu trả lời")).toContainText("mon");
  await expect(term(page, "moon")).toBeVisible();
});
