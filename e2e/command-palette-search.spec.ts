import { expect, test } from "@playwright/test";

test("command palette filters workspace destinations and navigates on Enter", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.keyboard.press("Control+k");
  await page.locator("#command-search").fill("Library");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/library$/);
});

test("command palette leaves focus alone on load and returns it to the trigger on close", async ({ page }) => {
  await page.goto("/app");
  const trigger = page.getByRole("button", { name: "Open quick navigation" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(trigger).not.toBeFocused();

  await page.keyboard.press("Control+k");
  await expect(page.locator("#command-search")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#command-search")).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(page.locator("#command-search")).toBeFocused();
  await page.locator(".palette-backdrop").click({ position: { x: 5, y: 5 } });
  await expect(page.locator("#command-search")).toBeHidden();
  await expect(trigger).toBeFocused();
});
