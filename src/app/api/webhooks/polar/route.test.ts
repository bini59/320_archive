import { createHmac } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createArchiveService, type ArchiveService } from "@/lib/archive/service";
import { config as proxyConfig } from "@/proxy";

let activeService: ArchiveService | null = null;

vi.mock("@/lib/archive/service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/archive/service")>();
  return {
    ...actual,
    getArchiveService: () => {
      if (!activeService) throw new Error("test service not initialized");
      return activeService;
    },
  };
});

const { POST } = await import("./route");

const WEBHOOK_SECRET = "whsec_dGVzdF9wb2xhcl93ZWJob29rX3NlY3JldF8xMjM0NQ==";
const MONTHLY_PRODUCT_ID = "prod_pro_monthly";
const YEARLY_PRODUCT_ID = "prod_pro_yearly";

function signWebhook(body: string, webhookId: string, secret = WEBHOOK_SECRET, timestamp = Math.floor(Date.now() / 1000)) {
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

function makeSubscriptionPayload(overrides: Record<string, unknown> = {}) {
  return {
    id: "sub_polar_1",
    created_at: "2026-06-01T00:00:00.000Z",
    modified_at: null,
    amount: 500,
    currency: "usd",
    recurring_interval: "month",
    recurring_interval_count: 1,
    status: "active",
    current_period_start: "2026-06-01T00:00:00.000Z",
    current_period_end: "2026-07-01T00:00:00.000Z",
    current_meter_period_start: null,
    current_meter_period_end: null,
    trial_start: null,
    trial_end: null,
    cancel_at_period_end: false,
    canceled_at: null,
    started_at: "2026-06-01T00:00:00.000Z",
    ends_at: null,
    ended_at: null,
    pause_at_period_end: false,
    paused_at: null,
    resumes_at: null,
    customer_id: "cus_polar_1",
    product_id: MONTHLY_PRODUCT_ID,
    discount_id: null,
    checkout_id: "chk_1",
    units: null,
    customer_cancellation_reason: null,
    customer_cancellation_comment: null,
    metadata: {},
    customer: {
      id: "cus_polar_1",
      created_at: "2026-06-01T00:00:00.000Z",
      modified_at: null,
      metadata: {},
      external_id: "u-1",
      email: "u1@example.test",
      email_verified: true,
      type: "individual",
      name: "User One",
      billing_name: null,
      billing_address: null,
      tax_id: null,
      organization_id: "org_1",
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

function makeWebhookRequest(event: Record<string, unknown>, webhookId: string, headersOverride?: Record<string, string>) {
  const body = JSON.stringify({
    timestamp: "2026-06-01T00:00:00.000Z",
    api_version: "2026-10",
    ...event,
  });
  const headers = headersOverride ?? signWebhook(body, webhookId);
  return new Request("https://archive.example.test/api/webhooks/polar", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

describe("POST /api/webhooks/polar", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), "archive-polar-webhook-"));
    activeService = createArchiveService({
      databasePath: path.join(root, "db.sqlite"),
      archiveRoot: path.join(root, "archives"),
    });
    activeService.syncUser({
      userId: "u-1",
      email: "u1@example.test",
      name: "User One",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    vi.stubEnv("POLAR_ACCESS_TOKEN", "polar_oat_test");
    vi.stubEnv("POLAR_WEBHOOK_SECRET", WEBHOOK_SECRET);
    vi.stubEnv("POLAR_ENVIRONMENT", "sandbox");
    vi.stubEnv("POLAR_PRO_MONTHLY_PRODUCT_ID", MONTHLY_PRODUCT_ID);
    vi.stubEnv("POLAR_PRO_YEARLY_PRODUCT_ID", YEARLY_PRODUCT_ID);
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    activeService?.close();
    activeService = null;
    await rm(root, { recursive: true, force: true });
  });

  it("is not intercepted by src/proxy.ts auth matcher", () => {
    expect(proxyConfig.matcher).not.toContain("/api/webhooks/polar");
    for (const pattern of proxyConfig.matcher) {
      expect(pattern.startsWith("/api")).toBe(false);
      expect(pattern).not.toBe("/:path*");
    }
  });

  it("returns 403 when webhook signature verification fails", async () => {
    const req = makeWebhookRequest(
      { type: "subscription.active", data: makeSubscriptionPayload() },
      "msg_bad_sig",
      {
        "webhook-id": "msg_bad_sig",
        "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
        "webhook-signature": "v1,aW52YWxpZF9zaWduYXR1cmU=",
      },
    );

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(activeService!.getSubscription("u-1")).toBeNull();
  });

  it("deduplicates repeated webhook-id deliveries", async () => {
    const req1 = makeWebhookRequest(
      { type: "subscription.created", data: makeSubscriptionPayload({ status: "active" }) },
      "msg_dup_1",
    );
    const res1 = await POST(req1);
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({ received: true });

    // Mutate DB to prove the duplicate delivery does not overwrite it.
    activeService!.upsertSubscription({
      userId: "u-1",
      plan: "pro",
      billingInterval: "year",
      status: "active",
      polarCustomerId: "cus_polar_1",
      polarSubscriptionId: "sub_polar_1",
      polarProductId: YEARLY_PRODUCT_ID,
      currentPeriodEnd: "2027-07-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
    });

    const req2 = makeWebhookRequest(
      { type: "subscription.created", data: makeSubscriptionPayload({ status: "incomplete" }) },
      "msg_dup_1",
    );
    const res2 = await POST(req2);
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({ received: true, duplicate: true });
    expect(activeService!.getSubscription("u-1")?.billingInterval).toBe("year");
  });

  it("processes subscription lifecycle transitions: created -> updated (by polar_customer_id) -> canceled -> revoked", async () => {
    // 1. subscription.created matched by external_id
    const resCreated = await POST(
      makeWebhookRequest(
        { type: "subscription.created", data: makeSubscriptionPayload({ status: "incomplete" }) },
        "msg_life_1",
      ),
    );
    expect(resCreated.status).toBe(200);
    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "pro",
      billingInterval: "month",
      status: "incomplete",
      polarCustomerId: "cus_polar_1",
      polarSubscriptionId: "sub_polar_1",
      polarProductId: MONTHLY_PRODUCT_ID,
      cancelAtPeriodEnd: false,
    });

    // 2. subscription.active
    const resActive = await POST(
      makeWebhookRequest(
        { type: "subscription.active", data: makeSubscriptionPayload({ status: "active" }) },
        "msg_life_2",
      ),
    );
    expect(resActive.status).toBe(200);
    expect(activeService!.getUserEntitlement("u-1", new Date("2026-06-15T00:00:00.000Z")).plan).toBe("pro");

    // 3. subscription.updated without external_id (matched via polar_customer_id) switching to yearly
    const withoutExternalId = makeSubscriptionPayload({
      status: "active",
      product_id: YEARLY_PRODUCT_ID,
      recurring_interval: "year",
      current_period_end: "2027-06-01T00:00:00.000Z",
      customer: {
        ...makeSubscriptionPayload().customer,
        external_id: null,
      },
    });
    const resUpdated = await POST(
      makeWebhookRequest({ type: "subscription.updated", data: withoutExternalId }, "msg_life_3"),
    );
    expect(resUpdated.status).toBe(200);
    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "pro",
      billingInterval: "year",
      status: "active",
      polarProductId: YEARLY_PRODUCT_ID,
      currentPeriodEnd: "2027-06-01T00:00:00.000Z",
    });

    // 4. subscription.canceled preserves current_period_end and keeps Pro until period end
    const resCanceled = await POST(
      makeWebhookRequest(
        {
          type: "subscription.canceled",
          data: makeSubscriptionPayload({
            status: "canceled",
            product_id: YEARLY_PRODUCT_ID,
            recurring_interval: "year",
            current_period_end: "2027-06-01T00:00:00.000Z",
            cancel_at_period_end: true,
          }),
        },
        "msg_life_4",
      ),
    );
    expect(resCanceled.status).toBe(200);
    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "pro",
      status: "canceled",
      cancelAtPeriodEnd: true,
      currentPeriodEnd: "2027-06-01T00:00:00.000Z",
    });
    expect(activeService!.getUserEntitlement("u-1", new Date("2027-05-31T23:59:59.000Z")).plan).toBe("pro");
    expect(activeService!.getUserEntitlement("u-1", new Date("2027-06-01T00:00:00.000Z")).plan).toBe("free");

    // 5. subscription.revoked immediately downgrades to free
    const resRevoked = await POST(
      makeWebhookRequest(
        {
          type: "subscription.revoked",
          data: makeSubscriptionPayload({
            status: "canceled",
            product_id: YEARLY_PRODUCT_ID,
            recurring_interval: "year",
            current_period_end: "2027-06-01T00:00:00.000Z",
          }),
        },
        "msg_life_5",
      ),
    );
    expect(resRevoked.status).toBe(200);
    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "free",
      status: "revoked",
      cancelAtPeriodEnd: false,
    });
    expect(activeService!.getUserEntitlement("u-1", new Date("2026-06-15T00:00:00.000Z")).plan).toBe("free");

    // 6. Late subscription.updated / subscription.canceled for the SAME revoked subscription must not resurrect Pro
    const resLateUpdated = await POST(
      makeWebhookRequest(
        {
          type: "subscription.updated",
          data: makeSubscriptionPayload({
            status: "canceled",
            product_id: YEARLY_PRODUCT_ID,
            recurring_interval: "year",
            current_period_end: "2027-06-01T00:00:00.000Z",
            ended_at: "2026-06-15T00:00:00.000Z",
          }),
        },
        "msg_life_6",
      ),
    );
    expect(resLateUpdated.status).toBe(200);
    expect(await resLateUpdated.json()).toEqual({ received: true, ignored: true });
    expect(activeService!.getSubscription("u-1")).toMatchObject({ plan: "free", status: "revoked" });

    const resLateCanceled = await POST(
      makeWebhookRequest(
        {
          type: "subscription.canceled",
          data: makeSubscriptionPayload({
            status: "canceled",
            product_id: YEARLY_PRODUCT_ID,
            recurring_interval: "year",
            current_period_end: "2027-06-01T00:00:00.000Z",
          }),
        },
        "msg_life_7",
      ),
    );
    expect(resLateCanceled.status).toBe(200);
    expect(await resLateCanceled.json()).toEqual({ received: true, ignored: true });
    expect(activeService!.getSubscription("u-1")).toMatchObject({ plan: "free", status: "revoked" });

    // 7. Re-subscribing later with a NEW subscription ID syncs cleanly via order.paid
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const resResubscribe = await POST(
      makeWebhookRequest(
        {
          type: "order.paid",
          data: {
            id: "ord_resub_1",
            paid: true,
            status: "paid",
            customer_id: "cus_polar_1",
            product_id: MONTHLY_PRODUCT_ID,
            subscription_id: "sub_polar_new_2",
            customer: { id: "cus_polar_1", external_id: "u-1" },
            subscription: {
              id: "sub_polar_new_2",
              status: "active",
              product_id: MONTHLY_PRODUCT_ID,
              recurring_interval: "month",
              current_period_end: "2026-09-01T00:00:00.000Z",
              cancel_at_period_end: false,
            },
          },
        },
        "msg_life_8",
      ),
    );
    expect(resResubscribe.status).toBe(200);
    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "pro",
      status: "active",
      polarSubscriptionId: "sub_polar_new_2",
    });
    infoSpy.mockRestore();
  });

  it("handles order.paid and syncs subscription metadata", async () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const res = await POST(
      makeWebhookRequest(
        {
          type: "order.paid",
          data: {
            id: "ord_1",
            paid: true,
            status: "paid",
            customer_id: "cus_polar_1",
            product_id: MONTHLY_PRODUCT_ID,
            subscription_id: "sub_polar_1",
            customer: { id: "cus_polar_1", external_id: "u-1" },
            subscription: {
              id: "sub_polar_1",
              status: "active",
              product_id: MONTHLY_PRODUCT_ID,
              recurring_interval: "month",
              current_period_end: "2026-08-01T00:00:00.000Z",
              cancel_at_period_end: false,
            },
          },
        },
        "msg_order_1",
      ),
    );

    expect(res.status).toBe(200);
    expect(infoSpy).toHaveBeenCalled();
    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "pro",
      billingInterval: "month",
      status: "active",
      polarCustomerId: "cus_polar_1",
      polarSubscriptionId: "sub_polar_1",
      currentPeriodEnd: "2026-08-01T00:00:00.000Z",
    });
    infoSpy.mockRestore();
  });

  it("ignores delayed cancel/revoke/ended webhooks when the user has an active manual Pro subscription", async () => {
    // User had a previous Polar customer ID, then was granted manual Pro (polarSubscriptionId = null).
    activeService!.upsertSubscription({
      userId: "u-1",
      plan: "pro",
      billingInterval: null,
      status: "active",
      polarCustomerId: "cus_polar_1",
      polarSubscriptionId: null,
      polarProductId: null,
      currentPeriodEnd: "2027-06-01T14:59:59.999Z",
      cancelAtPeriodEnd: false,
    });

    const resCanceled = await POST(
      makeWebhookRequest(
        {
          type: "subscription.canceled",
          data: makeSubscriptionPayload({
            id: "sub_old_polar",
            status: "canceled",
            cancel_at_period_end: true,
          }),
        },
        "msg_manual_guard_1",
      ),
    );
    expect(resCanceled.status).toBe(200);
    expect(await resCanceled.json()).toEqual({ received: true, ignored: true });

    const resRevoked = await POST(
      makeWebhookRequest(
        {
          type: "subscription.revoked",
          data: makeSubscriptionPayload({
            id: "sub_old_polar",
            status: "canceled",
          }),
        },
        "msg_manual_guard_2",
      ),
    );
    expect(resRevoked.status).toBe(200);
    expect(await resRevoked.json()).toEqual({ received: true, ignored: true });

    const resUpdatedEnded = await POST(
      makeWebhookRequest(
        {
          type: "subscription.updated",
          data: makeSubscriptionPayload({
            id: "sub_old_polar",
            status: "canceled",
            ended_at: "2026-06-15T00:00:00.000Z",
          }),
        },
        "msg_manual_guard_3",
      ),
    );
    expect(resUpdatedEnded.status).toBe(200);
    expect(await resUpdatedEnded.json()).toEqual({ received: true, ignored: true });

    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "pro",
      status: "active",
      polarCustomerId: "cus_polar_1",
      polarSubscriptionId: null,
      currentPeriodEnd: "2027-06-01T14:59:59.999Z",
    });

    // A genuinely new active Polar subscription still transitions cleanly.
    const resNewActive = await POST(
      makeWebhookRequest(
        {
          type: "subscription.active",
          data: makeSubscriptionPayload({
            id: "sub_new_polar",
            status: "active",
            current_period_end: "2027-08-01T00:00:00.000Z",
          }),
        },
        "msg_manual_guard_4",
      ),
    );
    expect(resNewActive.status).toBe(200);
    expect(await resNewActive.json()).toEqual({ received: true });
    expect(activeService!.getSubscription("u-1")).toMatchObject({
      plan: "pro",
      status: "active",
      polarSubscriptionId: "sub_new_polar",
      currentPeriodEnd: "2027-08-01T00:00:00.000Z",
    });
  });

  it("returns 503 when Polar billing is not configured", async () => {
    vi.stubEnv("POLAR_WEBHOOK_SECRET", "");
    const res = await POST(
      makeWebhookRequest({ type: "subscription.active", data: makeSubscriptionPayload() }, "msg_unconf"),
    );
    expect(res.status).toBe(503);
  });
});
