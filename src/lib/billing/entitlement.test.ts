import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createArchiveService, type ArchiveService } from "../archive/service";
import { PLAN_LIMITS } from "./plans";

const roots: string[] = [];
const services: ArchiveService[] = [];

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "archive-entitlement-"));
  roots.push(root);
  const service = createArchiveService(
    {
      databasePath: path.join(root, "db.sqlite"),
      archiveRoot: path.join(root, "archives"),
    },
    {
      capture: {
        async capture(url) {
          return {
            bytes: Buffer.from(`<!doctype html><html><head><title>Saved</title></head><body>${url}</body></html>`),
            finalUrl: url,
            contentType: "text/html; charset=utf-8",
          };
        },
      },
    },
  );
  services.push(service);
  return { service };
}

afterEach(async () => {
  services.splice(0).forEach((s) => s.close());
  await Promise.all(roots.splice(0).map((r) => rm(r, { recursive: true, force: true })));
});

describe("ArchiveService getUserEntitlement", () => {
  it("returns free plan limits and live usage when user has no subscription", async () => {
    const { service } = await fixture();
    service.syncUser({
      userId: "u-free",
      email: "free@example.com",
      name: "Free",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    const folder = service.createFolder("u-free", "Docs");
    const created = await service.create("https://example.com/free-doc", "", "u-free", folder.id);
    expect(created.archive.status).toBe("saved");

    const entitlement = service.getUserEntitlement("u-free");
    expect(entitlement.plan).toBe("free");
    expect(entitlement.subscription).toBeNull();
    expect(entitlement.limits).toEqual(PLAN_LIMITS.free);
    expect(entitlement.usage.archiveCount).toBe(1);
    expect(entitlement.usage.folderCount).toBe(1);
    expect(entitlement.usage.storedBytes).toBeGreaterThan(0);
  });

  it("reflects subscription transitions including canceled grace period", async () => {
    const { service } = await fixture();
    service.syncUser({
      userId: "u-pro",
      email: "pro@example.com",
      name: "Pro",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });

    service.upsertSubscription({
      userId: "u-pro",
      plan: "pro",
      billingInterval: "year",
      status: "active",
      polarCustomerId: "cus_pro",
      polarSubscriptionId: "sub_pro",
      polarProductId: "prod_yearly",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
    });

    const active = service.getUserEntitlement("u-pro", new Date("2026-06-01T00:00:00.000Z"));
    expect(active.plan).toBe("pro");
    expect(active.limits).toEqual(PLAN_LIMITS.pro);
    expect(active.subscription).toMatchObject({ status: "active", billingInterval: "year" });

    service.upsertSubscription({
      userId: "u-pro",
      plan: "pro",
      billingInterval: "year",
      status: "canceled",
      polarCustomerId: "cus_pro",
      polarSubscriptionId: "sub_pro",
      polarProductId: "prod_yearly",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      cancelAtPeriodEnd: true,
    });

    const grace = service.getUserEntitlement("u-pro", new Date("2026-12-31T23:59:59.000Z"));
    expect(grace.plan).toBe("pro");
    expect(grace.limits).toEqual(PLAN_LIMITS.pro);
    expect(grace.subscription).toMatchObject({ status: "canceled", cancelAtPeriodEnd: true });

    const expired = service.getUserEntitlement("u-pro", new Date("2027-01-01T00:00:00.000Z"));
    expect(expired.plan).toBe("free");
    expect(expired.limits).toEqual(PLAN_LIMITS.free);
    expect(expired.subscription).toMatchObject({ status: "canceled", cancelAtPeriodEnd: true });
  });

  it("deduplicates webhook events through ArchiveService", async () => {
    const { service } = await fixture();
    expect(service.recordWebhookEventIfNew("evt_svc_1", "subscription.active")).toBe(true);
    expect(service.recordWebhookEventIfNew("evt_svc_1", "subscription.active")).toBe(false);
  });
});
