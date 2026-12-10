import { expect, test } from "@playwright/test";

test.describe("site landing and i18n routing", () => {
  test("renders public landing at / with default en locale and hreflang alternates", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1, name: "Preserve the web before it fades." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Launch InAmber" })).toHaveAttribute("href", "/app");

    for (const lang of ["en", "ko", "ja", "zh", "x-default"]) {
      await expect(page.locator(`link[rel="alternate"][hreflang="${lang}"]`)).toHaveCount(1);
    }
  });

  test("renders localized landing routes and switches locale with LanguageSwitcher", async ({ page }) => {
    await page.goto("/ko");
    await expect(page.locator("html")).toHaveAttribute("lang", "ko");
    await expect(page.getByRole("heading", { level: 1, name: "사라지기 전에 웹을 영구히 보존하세요." })).toBeVisible();

    const switcher = page.getByRole("combobox", { name: "언어" });
    await expect(switcher).toHaveValue("ko");
    await switcher.selectOption("ja");

    await expect(page).toHaveURL(/\/ja$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.getByRole("heading", { level: 1, name: "消える前に、ウェブをそのまま残す。" })).toBeVisible();

    await page.goto("/zh");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh");
    await expect(page.getByRole("heading", { level: 1, name: "在网页消逝之前，将其完整封存。" })).toBeVisible();
  });
});
