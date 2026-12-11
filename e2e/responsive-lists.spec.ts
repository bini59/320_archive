import { expect, test } from "@playwright/test";

test.describe("responsive archive lists", () => {
  test("returns 404 for the removed /archives public page and hides public links on landing", async ({ page }) => {
    const response = await page.goto("/archives");
    expect(response?.status()).toBe(404);

    await page.goto("/");
    await expect(page.locator('a[href="/archives"]')).toHaveCount(0);
  });

  test("wraps long folder names without horizontal overflow on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/library");

    const folderName = `긴 폴더 이름 ${Date.now()} ${"이름".repeat(18)}`;
    await page.getByLabel("New folder name").fill(folderName);
    await page.getByRole("button", { name: "Create folder" }).click();
    await expect(page.locator(".library-folder-grid")).toBeVisible();

    const pageWidth = await page.evaluate(() => document.documentElement.clientWidth);
    const folder = page.locator(".library-folder-card", { hasText: folderName });
    await expect(folder).toBeVisible();
    expect(await folder.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(pageWidth);
    expect(await page.locator(".library-page").evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(pageWidth);
  });
});
