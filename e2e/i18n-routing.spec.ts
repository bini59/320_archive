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

  test("switches app shell and internal pages across en, ko, ja, and zh", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/app");

    const sidebar = page.getByRole("complementary");
    const switcher = sidebar.getByRole("combobox", { name: "Language" });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(sidebar.getByRole("link", { name: "Save Page" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name: "Save Page" })).toBeVisible();

    await switcher.selectOption("ko");
    await expect(page.locator("html")).toHaveAttribute("lang", "ko");
    await expect(sidebar.getByRole("link", { name: "사이트 등록" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name: "사이트 등록" })).toBeVisible();

    await sidebar.getByRole("link", { name: "사이트 환경설정" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole("heading", { level: 1, name: "사이트 환경설정" })).toBeVisible();

    await sidebar.getByRole("combobox", { name: "언어" }).selectOption("ja");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.getByRole("heading", { level: 1, name: "設定" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "設定" })).toHaveAttribute("aria-current", "page");

    await sidebar.getByRole("combobox", { name: "言語" }).selectOption("zh");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh");
    await expect(page.getByRole("heading", { level: 1, name: "站点设置" })).toBeVisible();
    await expect(sidebar.getByRole("link", { name: "站点设置" })).toHaveAttribute("aria-current", "page");
  });
});
