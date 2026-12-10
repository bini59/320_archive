import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.get("http://127.0.0.1:3101/reset-requests");
});

async function createFolderAndArchive(page: Page) {
  await page.goto("/library");
  const folderName = `카드 테스트 ${Date.now()}`;
  await page.getByLabel("New folder name").fill(folderName);
  await page.getByRole("button", { name: "Create folder" }).click();
  const folderCard = page.locator("a.library-folder-card", { hasText: folderName });
  await expect(folderCard).toBeVisible();
  const folderUrl = await folderCard.getAttribute("href");

  const longQuery = "title=" + "긴주소".repeat(32) + "&test=" + encodeURIComponent(folderName);
  await page.goto("/app");
  await page.getByLabel(/Folder/).selectOption({ label: folderName });
  await page.getByLabel(/URL/i).fill(`http://cards.fixture.test:3101/success?${longQuery}`);
  await page.getByRole("button", { name: /Add Archive|아카이브 추가/ }).click();
  await expect(page).toHaveURL(/\/archives\/[0-9a-f-]{36}$/);
  await page.goto(folderUrl!);
}

test.describe("folder archive cards", () => {
  test("uses cards on mobile with all archive actions and stays within the viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await createFolderAndArchive(page);

    const card = page.locator(".folder-archive-card");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText("Fixture saved title");
    await expect(card).toContainText("cards.fixture.test:3101");
    await expect(card).toContainText("Saved on");
    await expect(card.getByRole("combobox")).toBeVisible();
    await expect(card.getByRole("button", { name: "Save" })).toBeVisible();
    await expect(card.getByRole("link", { name: "Open" })).toBeVisible();

    const pageWidth = await page.evaluate(() => document.documentElement.clientWidth);
    expect(await card.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(pageWidth);
    expect(await page.locator("main").evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(pageWidth);

    await card.getByRole("combobox").selectOption("public");
    await card.getByRole("button", { name: "Save" }).click();
    await expect(page).toHaveURL(/\/library\/[0-9a-f-]{36}$/);
    await expect(page.locator(".folder-archive-card").getByRole("combobox")).toHaveValue("public");
  });

  test("uses the same archive cards on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await createFolderAndArchive(page);

    const card = page.locator(".folder-archive-card");
    await expect(card).toHaveCount(1);
    await expect(page.locator("table")).toHaveCount(0);
    await expect(card.getByRole("combobox")).toBeVisible();
    await expect(card.getByRole("link", { name: "Open" })).toBeVisible();
    const { clientWidth, scrollWidth } = await page.evaluate(() => ({ clientWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});
