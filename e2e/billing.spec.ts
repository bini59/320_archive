import { createHmac } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:3100";
const WEBHOOK_SECRET = "whsec_Z2VuZXJhdGVkX2UyZV9wb2xhcl93ZWJob29rX3NlY3JldA==";
const MONTHLY_PRODUCT_ID = "prod_e2e_pro_monthly";

function signPolarWebhook(
  body: string,
  webhookId: string,
  secret = WEBHOOK_SECRET,
  timestamp = Math.floor(Date.now() / 1000),
) {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key)
    .update(`${webhookId}.${timestamp}.${body}`)
    .digest("base64");
  return {
    "webhook-id": webhookId,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": `v1,${signature}`,
  };
}

function buildSubscriptionPayload(userId: string, overrides: Record<string, unknown> = {}) {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const customerId = `cus_${userId}`;
  const subscriptionId = `sub_${userId}`;

  return {
    id: subscriptionId,
    created_at: now.toISOString(),
    modified_at: null,
    amount: 600,
    currency: "usd",
    recurring_interval: "month",
    recurring_interval_count: 1,
    status: "active",
    current_period_start: now.toISOString(),
    current_period_end: nextMonth.toISOString(),
    current_meter_period_start: null,
    current_meter_period_end: null,
    trial_start: null,
    trial_end: null,
    cancel_at_period_end: false,
    canceled_at: null,
    started_at: now.toISOString(),
    ends_at: null,
    ended_at: null,
    pause_at_period_end: false,
    paused_at: null,
    resumes_at: null,
    customer_id: customerId,
    product_id: MONTHLY_PRODUCT_ID,
    discount_id: null,
    checkout_id: `chk_${userId}`,
    units: null,
    customer_cancellation_reason: null,
    customer_cancellation_comment: null,
    metadata: {},
    customer: {
      id: customerId,
      created_at: now.toISOString(),
      modified_at: null,
      metadata: {},
      external_id: userId,
      email: `${userId}@example.test`,
      email_verified: true,
      type: "individual",
      name: "E2E Billing User",
      billing_name: null,
      billing_address: null,
      tax_id: null,
      organization_id: "org_e2e",
      deleted_at: null,
      first_user_event_at: null,
      avatar_url: null,
    },
    product: { id: MONTHLY_PRODUCT_ID, name: "InAmber Pro Monthly" },
    discount: null,
    prices: [],
    meters: [],
    pending_update: null,
    ...overrides,
  };
}

async function sendPolarWebhook(
  request: APIRequestContext,
  event: { type: string; data: Record<string, unknown> },
  webhookId: string,
  headersOverride?: Record<string, string>,
) {
  const body = JSON.stringify({
    timestamp: new Date().toISOString(),
    api_version: "2026-10",
    ...event,
  });
  const headers = headersOverride ?? signPolarWebhook(body, webhookId);
  return request.post("/api/webhooks/polar", {
    headers: { "content-type": "application/json", ...headers },
    data: body,
  });
}

async function startAsFreeUser(page: Page, label: string): Promise<string> {
  const userId = `e2e-billing-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await page.context().addCookies([{ name: "sid", value: userId, url: BASE_URL }]);
  return userId;
}

async function createFolderOnLibrary(page: Page, name: string) {
  await page.getByLabel(/New folder name|새 폴더 이름/).fill(name);
  await page.getByRole("button", { name: /Create folder|폴더 만들기/ }).click();
  await expect(page.locator(".library-folder-card", { hasText: name })).toBeVisible();
}

test.describe("billing, webhooks, and plan quotas", () => {
  test.beforeEach(async ({ request }) => {
    await request.get("http://127.0.0.1:3101/reset-requests");
  });

  test("displays Free plan defaults and usage meters on settings", async ({ page }) => {
    await startAsFreeUser(page, "defaults");

    const entitlementRes = await page.request.get("/api/billing/entitlement");
    expect(entitlementRes.status()).toBe(200);
    expect(entitlementRes.headers()["cache-control"]).toBe("private, no-store");
    const entitlement = await entitlementRes.json();
    expect(entitlement).toMatchObject({
      plan: "free",
      usage: { archiveCount: 0, storedBytes: 0, folderCount: 0 },
      limits: {
        maxArchives: 30,
        maxStorageBytes: 200 * 1024 * 1024,
        maxFolders: 3,
        renderedCaptureEnabled: false,
      },
    });

    await page.goto("/settings");
    const section = page.getByRole("region", { name: "구독 및 사용량" });
    await expect(section).toBeVisible();
    await expect(section.locator(".badge", { hasText: /^Free$/ })).toBeVisible();
    await expect(section.getByText("Free 플랜을 이용 중입니다.")).toBeVisible();
    await expect(section.getByText("0 / 30", { exact: true })).toBeVisible();
    await expect(section.getByText("0 B / 200 MB", { exact: true })).toBeVisible();
    await expect(section.getByText("0 / 3", { exact: true })).toBeVisible();
    await expect(section.getByRole("link", { name: /구독 관리/ })).toHaveCount(0);

    const upgradeLink = section.getByRole("link", { name: "월간 Pro 업그레이드" });
    await expect(upgradeLink).toHaveAttribute("href", "/api/billing/checkout?interval=month");
    await section.getByRole("button", { name: /연간/ }).click();
    await expect(section.getByRole("link", { name: "연간 Pro 업그레이드" })).toHaveAttribute(
      "href",
      "/api/billing/checkout?interval=year",
    );
  });

  test("rejects Polar webhook requests with an invalid signature (403)", async ({ page }) => {
    const userId = await startAsFreeUser(page, "badsig");

    // Ensure user exists in SQLite before webhook delivery
    const beforeRes = await page.request.get("/api/billing/entitlement");
    expect(beforeRes.status()).toBe(200);
    expect((await beforeRes.json()).plan).toBe("free");

    const badWebhookId = `msg_bad_${userId}`;
    const res = await sendPolarWebhook(
      page.request,
      { type: "subscription.active", data: buildSubscriptionPayload(userId, { status: "active" }) },
      badWebhookId,
      {
        "webhook-id": badWebhookId,
        "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
        "webhook-signature": "v1,aW52YWxpZF9zaWduYXR1cmU=",
      },
    );
    expect(res.status()).toBe(403);
    expect(await res.json()).toEqual({ error: "Invalid webhook signature" });

    const afterRes = await page.request.get("/api/billing/entitlement");
    expect((await afterRes.json()).plan).toBe("free");
  });

  test("enforces Free folder limit, upgrades via signed webhooks, and downgrades on revoke while keeping read/delete", async ({
    page,
  }) => {
    const userId = await startAsFreeUser(page, "lifecycle");

    // 1. Free user hits 3-folder limit
    await page.goto("/library");
    await createFolderOnLibrary(page, "무료 폴더 1");
    await createFolderOnLibrary(page, "무료 폴더 2");
    await createFolderOnLibrary(page, "무료 폴더 3");
    await expect(page.locator(".library-folder-card")).toHaveCount(3);

    // 4th folder is blocked with upgrade prompt
    await page.getByLabel(/New folder name|새 폴더 이름/).fill("차단될 폴더 4");
    await page.getByRole("button", { name: /Create folder|폴더 만들기/ }).click();
    await expect(page.locator("#library-folder-error")).toContainText("최대 3개의 폴더만 만들 수 있습니다");
    const callout = page.locator(".upgrade-callout");
    await expect(callout).toBeVisible();
    await expect(callout.getByRole("link", { name: /Upgrade to Pro|Pro 업그레이드/ })).toHaveAttribute("href", "/settings#billing");
    await expect(page.locator(".library-folder-card")).toHaveCount(3);

    // 2. Signed Polar webhooks (subscription.created -> subscription.active) upgrade user to Pro
    const createdRes = await sendPolarWebhook(
      page.request,
      { type: "subscription.created", data: buildSubscriptionPayload(userId, { status: "incomplete" }) },
      `msg_created_${userId}`,
    );
    expect(createdRes.status()).toBe(200);
    expect(await createdRes.json()).toEqual({ received: true });

    const activeRes = await sendPolarWebhook(
      page.request,
      { type: "subscription.active", data: buildSubscriptionPayload(userId, { status: "active" }) },
      `msg_active_${userId}`,
    );
    expect(activeRes.status()).toBe(200);
    expect(await activeRes.json()).toEqual({ received: true });

    // Settings reflects Pro badge, unlimited meters, and portal link
    await page.goto("/settings");
    const section = page.getByRole("region", { name: "구독 및 사용량" });
    await expect(section.locator(".badge", { hasText: "Pro · 월간" })).toBeVisible();
    await expect(section.getByText("Pro 플랜을 이용 중입니다.")).toBeVisible();
    await expect(section.getByText("3 / 무제한", { exact: true })).toBeVisible();
    await expect(section.getByRole("link", { name: /구독 관리/ })).toHaveAttribute("href", "/api/billing/portal");

    // 3. Pro user can create a 4th folder and save an archive
    await page.goto("/library");
    await createFolderOnLibrary(page, "프로 폴더 4");
    await expect(page.locator(".library-folder-card")).toHaveCount(4);

    await page.goto("/app");
    await page.getByLabel(/Folder|보관 폴더/).selectOption({ label: "프로 폴더 4" });
    await page.getByLabel(/Visibility|공개 설정/).selectOption("public");
    await page.getByLabel(/URL/i).fill(`http://billing.fixture.test:3101/success?user=${userId}`);
    await page.getByRole("button", { name: /Add Archive|아카이브 추가/ }).click();
    await expect(page).toHaveURL(/\/archives\/[0-9a-f-]{36}$/);
    const archiveUrl = page.url();
    await expect(page.getByText("Fixture saved title").first()).toBeVisible();

    // 4. Signed subscription.revoked webhook downgrades back to Free
    const revokedRes = await sendPolarWebhook(
      page.request,
      { type: "subscription.revoked", data: buildSubscriptionPayload(userId, { status: "canceled" }) },
      `msg_revoked_${userId}`,
    );
    expect(revokedRes.status()).toBe(200);
    expect(await revokedRes.json()).toEqual({ received: true });

    await page.goto("/settings");
    await expect(section.locator(".badge", { hasText: /^Free$/ })).toBeVisible();
    await expect(section.getByText("Free 플랜을 이용 중입니다.")).toBeVisible();
    await expect(section.getByText("4 / 3", { exact: true })).toBeVisible();

    // New folder creation is blocked again on Free plan (4/3 folders)
    await page.goto("/library");
    await page.getByLabel(/New folder name|새 폴더 이름/).fill("강등 후 차단 폴더 5");
    await page.getByRole("button", { name: /Create folder|폴더 만들기/ }).click();
    await expect(page.locator("#library-folder-error")).toContainText("최대 3개의 폴더만 만들 수 있습니다");
    await expect(page.locator(".upgrade-callout")).toBeVisible();
    await expect(page.locator(".library-folder-card")).toHaveCount(4);

    // 5. Existing archive remains readable after downgrade
    await page.goto(archiveUrl);
    await expect(page.getByRole("heading", { name: "Fixture saved title" })).toBeVisible();

    // 6. Existing archive can still be deleted after downgrade (using SSO admin session)
    await page.context().addCookies([{ name: "sid", value: "e2e-admin", url: BASE_URL }]);

    await page.goto(archiveUrl);
    await page.getByRole("button", { name: "아카이브 삭제" }).click();
    await page.getByRole("button", { name: "영구 삭제" }).click();
    await expect(page).toHaveURL(/\/archives\?deleted=1$/);
    await expect(page.getByText(/Archive deleted\.|아카이브를 삭제했습니다\./)).toBeVisible();

    await page.context().addCookies([{ name: "sid", value: userId, url: BASE_URL }]);

    await page.goto(archiveUrl);
    await expect(page.getByText("아카이브를 찾을 수 없습니다")).toBeVisible();

    const finalEntitlementRes = await page.request.get("/api/billing/entitlement");
    expect(await finalEntitlementRes.json()).toMatchObject({
      plan: "free",
      usage: { archiveCount: 0, folderCount: 4 },
    });
  });
});
