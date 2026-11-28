import { expect, test, type Page } from "@playwright/test";
import { TEST_ACCOUNTS, seedTestAccounts } from "./test-accounts.ts";
import { signIn } from "./support.ts";

test.beforeEach(async () => {
  await seedTestAccounts();
});

async function saveWord(page: Page, term: string) {
  const response = await page.request.post("/api/vocabulary", {
    data: { term, translation: `${term} nghĩa`, partofSpeech: "OTHER" },
    headers: { origin: "http://localhost:3000" },
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { id: string }).id;
}

test("Pro previews an AI deck, saves it and studies the new example", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.pro);
  const words = ["gate", "ticket", "oven", "recipe", "bake"];
  const ids: string[] = [];
  for (const term of words) ids.push(await saveWord(page, term));

  const item = (index: number) => ({
    id: ids[index],
    term: words[index],
    translation: `${words[index]} nghĩa`,
    partofSpeech: "NOUN",
    contextSentence: `Here is the ${words[index]} we need.`,
    contextTranslation: `Đây là ${words[index]}.`,
    generated: true,
  });
  // The AI call is mocked: this checks the flow, not the model. Saving is real.
  await page.route("**/api/vocabulary-set/generate/preview", (route) =>
    route.fulfill({
      json: {
        parentName: "Daily",
        groups: [
          { name: "Travel", items: [item(0), item(1)] },
          { name: "Kitchen", items: [item(2), item(3), item(4)] },
        ],
      },
    }),
  );

  await page.goto("/vocabulary?tab=sets");
  await page.getByRole("button", { name: "Tạo bộ" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên bộ").fill("Daily");
  await dialog.getByLabel("Tự động").click();
  await dialog.getByRole("button", { name: "Tạo bằng AI" }).click();

  await expect(dialog.getByText("Daily::Kitchen")).toBeVisible();
  await expect(dialog.getByText("Here is the gate we need.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Lưu bộ" })).toBeInViewport();
  await dialog.getByRole("button", { name: "Lưu bộ" }).click();
  await expect(dialog).toHaveCount(0);

  const row = (name: string) =>
    page.getByTestId("deck-row").filter({ has: page.getByRole("button", { name, exact: true }) });
  await expect(row("Daily")).toContainText("5");
  await row("Travel").getByRole("link", { name: "Ôn tập" }).click();
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(page.getByTestId("cloze")).toHaveText("Here is the ____ we need.");
  await page.getByRole("button", { name: /Hiện đáp án/ }).click();
  await expect(page.getByText("Đây là gate.")).toBeVisible();
  await expect(page.getByTitle("Câu ví dụ do AI viết")).toBeVisible();
});

test("a running generation can be cancelled", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.pro);
  await saveWord(page, "gate");
  await saveWord(page, "ticket");
  // Never answered, so the request stays in flight until the page drops it.
  await page.route("**/api/vocabulary-set/generate/preview", () => {});

  await page.goto("/vocabulary?tab=sets");
  await page.getByRole("button", { name: "Tạo bộ" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên bộ").fill("Daily");
  await dialog.getByLabel("Tự động").click();
  await dialog.getByRole("button", { name: "Tạo bằng AI" }).click();
  await expect(dialog.getByText("Đang nhóm từ và viết ví dụ…")).toBeVisible();
  await dialog.getByRole("button", { name: "Huỷ" }).click();

  await expect(dialog.getByRole("button", { name: "Tạo bằng AI" })).toBeEnabled();
  await expect(page.getByText("Đã có lỗi xảy ra")).toHaveCount(0);
});

test("a retry that fails keeps the preview, and the generator can be left", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.pro);
  const id = await saveWord(page, "gate");
  await saveWord(page, "ticket");
  let calls = 0;
  await page.route("**/api/vocabulary-set/generate/preview", (route) =>
    ++calls === 1
      ? route.fulfill({
          json: {
            parentName: "Daily",
            groups: [
              {
                name: "Travel",
                items: [
                  {
                    id,
                    term: "gate",
                    translation: "gate nghĩa",
                    partofSpeech: "NOUN",
                    contextSentence: "Go to the gate.",
                    contextTranslation: "Đến cổng.",
                    generated: true,
                  },
                ],
              },
            ],
          },
        })
      : route.fulfill({
          status: 502,
          json: { error: { code: "INTERNAL", reason: "ai.generation_failed", message: "Internal server error" } },
        }),
  );

  await page.goto("/vocabulary?tab=sets");
  await page.getByRole("button", { name: "Tạo bộ" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên bộ").fill("Daily");
  await dialog.getByLabel("Tự động").click();
  await dialog.getByRole("button", { name: "Quay lại" }).click();
  await expect(dialog.getByLabel("Tên bộ")).toHaveValue("Daily");

  await dialog.getByLabel("Tự động").click();
  await dialog.getByRole("button", { name: "Tạo bằng AI" }).click();
  await dialog.getByRole("button", { name: "Tạo lại" }).click();

  await expect(dialog.getByRole("alert")).toContainText("AI không tạo được bộ từ");
  await expect(dialog.getByText("Go to the gate.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Lưu bộ" })).toBeEnabled();
});

test("Free users are not offered the generator", async ({ page }) => {
  await signIn(page, TEST_ACCOUNTS.free);
  await page.goto("/vocabulary?tab=sets");
  await page.getByRole("button", { name: "Tạo bộ" }).click();

  await expect(page.getByRole("dialog").getByLabel("Tên bộ")).toBeVisible();
  await expect(page.getByRole("dialog").getByLabel("Tự động")).toHaveCount(0);
});
