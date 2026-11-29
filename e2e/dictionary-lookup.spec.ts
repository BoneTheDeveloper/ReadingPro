import { expect, test } from "@playwright/test";
import { TEST_ACCOUNTS, seedTestAccounts } from "./test-accounts.ts";
import { backToStudio, countRequests, openStudy, signIn, translateWord } from "./support.ts";

// Every test starts from freshly seeded accounts with no lookups or saved words.
test.beforeEach(async () => {
  await seedTestAccounts();
});

test.describe("Free user", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, TEST_ACCOUNTS.free);
    await openStudy(page);
  });

  test("Dịch opens the Studio view with the dictionary, without the AI", async ({ page }) => {
    const translate = countRequests(page, "POST", "/api/translate");
    await page.getByRole("button", { name: "Collapse studio panel" }).click();

    await translateWord(page, "looks");

    const view = page.getByRole("navigation", { name: "Đường dẫn" });
    await expect(view.getByText("Tra từ")).toBeVisible();
    await expect(page.getByRole("heading", { name: "look", exact: true })).toBeVisible();
    // The particle after the selection picks the phrasal verb.
    await expect(page.getByText("Theo câu")).toBeVisible();
    await expect(page.getByText("to look after").first()).toBeVisible();
    // The AI meaning is a Pro feature: locked, and never requested.
    await expect(page.getByRole("button", { name: "Dịch theo ngữ cảnh" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Nâng cấp Pro" })).toBeVisible();
    expect(translate.count).toBe(0);
  });

  test("shows the word's own entry first and its base form second", async ({ page }) => {
    await translateWord(page, "running");

    await expect(page.getByRole("heading", { name: "running", exact: true })).toBeVisible();
    await page.getByRole("tab", { name: /^run\s*· dạng gốc/ }).click();
    await expect(page.getByRole("heading", { name: "run", exact: true })).toBeVisible();
  });

  test("saves a picked meaning under the headword it belongs to", async ({ page }) => {
    await translateWord(page, "running");

    await page.getByRole("tab", { name: /^run\s*· dạng gốc/ }).click();
    await page.getByRole("button", { name: "chạy", exact: true }).first().click();
    await expect(page.getByLabel("Nghĩa sẽ lưu")).toHaveValue("chạy");
    await expect(page.getByText(/^Lưu “run” vào từ vựng$/)).toBeVisible();
    await page.getByRole("button", { name: "Lưu vào từ vựng" }).click();
    await expect(page.getByRole("button", { name: "Đã lưu" })).toBeVisible();

    await page.goto("/vocabulary/browse");
    await expect(page.getByText("run", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("chạy", { exact: true }).first()).toBeVisible();
  });

  test("an unknown word shows the not-found state and records nothing", async ({ page }) => {
    await page.getByRole("button", { name: "Mở tra từ" }).click();
    await page.getByLabel("Từ cần tra").fill("qzxv");
    await page.getByRole("button", { name: "Tra", exact: true }).click();

    await expect(page.getByText(/Không có trong từ điển/)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Cambridge/ })).toBeVisible();
    await backToStudio(page);
    await expect(page.getByText(/Từ đã tra/)).toHaveCount(0);
  });

  test("a lookup is listed, survives a reload, reopens, and can be deleted", async ({ page }) => {
    await translateWord(page, "looks");
    await expect(page.getByText("to look after").first()).toBeVisible();
    await backToStudio(page);

    const rows = page.getByRole("region", { name: "Từ đã tra" });
    await expect(rows.getByText("Từ đã tra (1)")).toBeVisible();
    await page.reload();
    await expect(rows.getByText("look", { exact: true })).toBeVisible();

    await rows.getByText("look", { exact: true }).click();
    await expect(page.getByText("to look after").first()).toBeVisible();
    await backToStudio(page);

    await rows.getByRole("button", { name: "Xóa khỏi danh sách", exact: true }).click();
    await page.getByRole("menuitem", { name: "Xóa khỏi danh sách" }).click();
    await expect(page.getByText(/Từ đã tra/)).toHaveCount(0);
  });

  test("switching passages closes an open lookup view", async ({ page }) => {
    await translateWord(page, "looks");
    const breadcrumb = page.getByRole("navigation", { name: "Đường dẫn" });
    await expect(breadcrumb).toBeVisible();

    await page.getByText("Second passage").click();

    await expect(page.locator(".reading-content")).toContainText("The weather was calm");
    await expect(breadcrumb).toHaveCount(0);
  });
});

test.describe("Pro user", () => {
  test("Dịch opens the Studio view; the AI meaning is sent only on request", async ({ page }) => {
    // The AI call is mocked: this checks the flow, not the model.
    await page.route("**/api/translate", (route) =>
      route.fulfill({ json: { translation: "chăm sóc", lemma: "look after", partOfSpeech: "VERB" } }),
    );
    const translate = countRequests(page, "POST", "/api/translate");
    await signIn(page, TEST_ACCOUNTS.pro);
    await openStudy(page);

    await translateWord(page, "looks");

    // No in-place translation: the meaning opens in the Studio panel, like for Free.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Đường dẫn" }).getByText("Tra từ")).toBeVisible();
    await expect(page.getByText("to look after").first()).toBeVisible();
    expect(translate.count).toBe(0);

    await page.getByRole("button", { name: "Dịch theo ngữ cảnh" }).click();
    const aiMeaning = page.getByRole("button", { name: /chăm sóc\s*look after/ });
    await expect(aiMeaning).toBeVisible();
    expect(translate.count).toBe(1);

    await aiMeaning.click();
    await expect(page.getByText(/^Lưu “look after” vào từ vựng$/)).toBeVisible();
    await expect(page.getByLabel("Nghĩa sẽ lưu")).toHaveValue("chăm sóc");
    await page.getByRole("button", { name: "Lưu vào từ vựng" }).click();
    await expect(page.getByRole("button", { name: "Đã lưu" })).toBeVisible();
  });
});
