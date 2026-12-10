import { expect, test } from "@playwright/test";

test.describe("billing settings dashboard", () => {
  test("renders subscription badge, usage gauges, portal CTA, and entitlement API", async ({ page, request }) => {
    const apiRes = await request.get("/api/billing/entitlement");
    expect(apiRes.status()).toBe(200);
    expect(apiRes.headers()["cache-control"]).toBe("private, no-store");
    const entitlement = await apiRes.json();
    expect(entitlement.plan).toBe("pro");
    expect(entitlement.usage).toMatchObject({
      archiveCount: expect.any(Number),
      storedBytes: expect.any(Number),
      folderCount: expect.any(Number),
    });

    await page.goto("/settings");
    const section = page.getByRole("region", { name: "구독 및 사용량" });
    await expect(section).toBeVisible();
    await expect(section.getByText("Pro", { exact: true })).toBeVisible();
    await expect(section.getByText("아카이브", { exact: true })).toBeVisible();
    await expect(section.getByText("저장 용량", { exact: true })).toBeVisible();
    await expect(section.getByText("폴더", { exact: true })).toBeVisible();

    const portalLink = section.getByRole("link", { name: /구독 관리/ });
    await expect(portalLink).toHaveAttribute("href", "/api/billing/portal");
  });

  test("shows checkout confirmation banner on ?checkout=success and allows dismissal", async ({ page }) => {
    await page.goto("/settings?checkout=success");
    const banner = page.getByRole("status").filter({ hasText: "결제가 완료되어 Pro 플랜이 활성화되었습니다." });
    await expect(banner).toBeVisible();

    await banner.getByRole("button", { name: "알림 닫기" }).click();
    await expect(banner).toBeHidden();
  });

  test("renders cleanly without horizontal overflow on mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings");
    await expect(page.getByRole("region", { name: "구독 및 사용량" })).toBeVisible();

    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasOverflow).toBe(false);
  });
});
