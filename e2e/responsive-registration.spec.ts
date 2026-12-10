import { expect, test, type Page } from "@playwright/test";

async function openRegistrationForm(page: Page) {
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Save Page" })).toBeVisible();
  await expect(page.locator(".archive-form-fields")).toBeVisible();
}

test("creates a folder in an accessible modal and selects it", async ({ page }) => {
  await openRegistrationForm(page);
  const folderSelect = page.getByLabel("Folder");
  const previousValue = await folderSelect.inputValue();
  const folderName = `Modal ${Date.now()}-${Math.random()}`;

  await folderSelect.selectOption("__new__");
  const dialog = page.getByRole("dialog", { name: "Create new folder" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Folder name")).toBeFocused();
  await dialog.getByLabel("Folder name").fill(folderName);
  await dialog.getByRole("button", { name: "Create folder", exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(folderSelect).toHaveValue(/.+/);
  await expect(folderSelect.locator("option:checked")).toHaveText(folderName);
  expect(await folderSelect.inputValue()).not.toBe(previousValue);
  await expect(folderSelect).toBeFocused();
});

test("shows a server validation error without closing the folder modal", async ({ page }) => {
  await openRegistrationForm(page);
  const folderSelect = page.getByLabel("Folder");
  const folderName = `Duplicate ${Date.now()}-${Math.random()}`;
  await folderSelect.selectOption("__new__");
  let dialog = page.getByRole("dialog", { name: "Create new folder" });
  await dialog.getByLabel("Folder name").fill(folderName);
  await dialog.getByRole("button", { name: "Create folder", exact: true }).click();
  await expect(dialog).toBeHidden();

  await folderSelect.selectOption("__new__");
  dialog = page.getByRole("dialog", { name: "Create new folder" });
  await dialog.getByLabel("Folder name").fill(folderName);
  await dialog.getByRole("button", { name: "Create folder", exact: true }).click();
  await expect(dialog.getByText("이미 같은 이름의 폴더가 있습니다.")).toBeVisible();
  await expect(dialog).toBeVisible();
});

test("cancels folder creation with Escape and returns focus to the picker", async ({ page }) => {
  await openRegistrationForm(page);
  const folderSelect = page.getByLabel("Folder");
  await folderSelect.selectOption("__new__");
  const dialog = page.getByRole("dialog", { name: "Create new folder" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(folderSelect).toBeFocused();
  await expect(folderSelect).not.toHaveValue("__new__");
});

test("keeps the registration form within the viewport on narrow mobile", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openRegistrationForm(page);

  const layout = await page.locator("main").evaluate((main) => {
    const form = main.querySelector(".archive-form-fields");
    const urlRow = main.querySelector(".archive-form-url-row");
    const url = main.querySelector<HTMLInputElement>("#archive-url");
    const submit = main.querySelector<HTMLButtonElement>("button[type=submit]");
    if (!form || !urlRow || !url || !submit) throw new Error("registration form contract missing");
    const formRect = form.getBoundingClientRect();
    const urlRect = url.getBoundingClientRect();
    const submitRect = submit.getBoundingClientRect();
    return {
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      formRight: formRect.right,
      urlRowDisplay: getComputedStyle(urlRow).display,
      urlWidth: urlRect.width,
      submitWidth: submitRect.width,
      formWidth: formRect.width,
    };
  });

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.formRight).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.urlRowDisplay).toBe("grid");
  expect(layout.urlWidth).toBeGreaterThan(0);
  expect(layout.submitWidth).toBeCloseTo(layout.formWidth, 0);
});

test("uses the available width for a balanced tablet URL row", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openRegistrationForm(page);

  const layout = await page.locator(".archive-form-url-row").evaluate((row) => {
    const input = row.querySelector("input");
    const button = row.querySelector("button");
    if (!input || !button) throw new Error("URL row contract missing");
    return {
      display: getComputedStyle(row).display,
      rowWidth: row.getBoundingClientRect().width,
      inputWidth: input.getBoundingClientRect().width,
      buttonWidth: button.getBoundingClientRect().width,
    };
  });

  expect(layout.display).toBe("grid");
  expect(layout.inputWidth).toBeGreaterThan(layout.buttonWidth);
  expect(layout.inputWidth + layout.buttonWidth).toBeLessThanOrEqual(layout.rowWidth);
});

test("gives form controls semantic groups that can wrap long validation text", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openRegistrationForm(page);

  await expect(page.locator(".archive-form-folder")).toContainText("Folder");
  await expect(page.locator(".archive-form-visibility")).toContainText("Visibility");
  await expect(page.locator(".archive-form-tags")).toContainText("Tags");
  await expect(page.locator(".archive-form-errors")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
