import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createArchiveService, type ArchiveService } from "@/lib/archive/service";
import {
  AdminSubscriptionError,
  grantManualProSubscription,
  listAdminUsers,
  parseManualExpiresAt,
  revokeManualProSubscription,
} from "./admin-users";

const roots: string[] = [];
const services: ArchiveService[] = [];

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "archive-admin-users-"));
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
            bytes: Buffer.from(`<!doctype html><html><head><title>Title</title></head><body>${url}</body></html>`),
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

describe("parseManualExpiresAt", () => {
  const now = new Date("2026-06-01T12:00:00.000Z");

  it("returns null for empty or null inputs (unlimited)", () => {
    expect(parseManualExpiresAt(null, now)).toBeNull();
    expect(parseManualExpiresAt(undefined, now)).toBeNull();
    expect(parseManualExpiresAt("", now)).toBeNull();
  });

  it("normalizes future ISO date (KST end-of-day) and datetime strings", () => {
    expect(parseManualExpiresAt("2026-06-01", now)).toBe("2026-06-01T14:59:59.999Z");
    expect(parseManualExpiresAt("2026-07-01T00:00:00.000Z", now)).toBe("2026-07-01T00:00:00.000Z");
  });

  it("rejects past dates, invalid calendar dates, datetime rollovers, and non-ISO strings", () => {
    expect(() => parseManualExpiresAt("2026-05-31", now)).toThrow(AdminSubscriptionError);
    expect(() => parseManualExpiresAt("2026-06-01T12:00:00.000Z", now)).toThrow(AdminSubscriptionError);
    expect(() => parseManualExpiresAt("2026-02-30", now)).toThrow(AdminSubscriptionError);
    expect(() => parseManualExpiresAt("2026-02-30T12:00:00Z", now)).toThrow(AdminSubscriptionError);
    expect(() => parseManualExpiresAt("next-week", now)).toThrow(AdminSubscriptionError);
  });
});

describe("admin user management and manual Pro subscriptions", () => {
  const now = new Date("2026-06-01T00:00:00.000Z");

  it("aggregates users, archives, storage bytes, folders, search, plan filter, and pagination", async () => {
    const { service } = await fixture();

    service.syncUser({
      userId: "u-alice",
      email: "alice@example.com",
      name: "Alice Kim",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    service.syncUser({
      userId: "u-bob",
      email: "bob@example.com",
      name: "Bob Park",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    service.syncUser({
      userId: "u-expired",
      email: "expired@example.com",
      name: "Expired Manual",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });

    const folder = service.createFolder("u-alice", "Reading");
    await service.create("https://example.com/a1", "", "u-alice", folder.id);
    await service.create("https://example.com/a2", "", "u-alice", folder.id);

    service.upsertSubscription({
      userId: "u-bob",
      plan: "pro",
      billingInterval: "month",
      status: "active",
      polarCustomerId: "cus_bob",
      polarSubscriptionId: "sub_bob",
      polarProductId: "prod_month",
      currentPeriodEnd: "2026-07-01T00:00:00.000Z",
    });

    service.upsertSubscription({
      userId: "u-expired",
      plan: "pro",
      status: "active",
      currentPeriodEnd: "2026-05-01T00:00:00.000Z",
    });

    const all = listAdminUsers({ page: 1, pageSize: 2 }, { service, now });
    expect(all.total).toBe(3);
    expect(all.pageCount).toBe(2);
    expect(all.items).toHaveLength(2);

    const alice = listAdminUsers({ q: "ALICE" }, { service, now });
    expect(alice.total).toBe(1);
    expect(alice.items[0]).toMatchObject({
      userId: "u-alice",
      archiveCount: 2,
      folderCount: 1,
      effectivePlan: "free",
      subscriptionSource: "none",
      canManageManualSubscription: true,
    });
    expect(alice.items[0].storedBytes).toBeGreaterThan(0);

    const proOnly = listAdminUsers({ plan: "pro" }, { service, now });
    expect(proOnly.items.map((u) => u.userId)).toEqual(["u-bob"]);
    expect(proOnly.items[0]).toMatchObject({
      effectivePlan: "pro",
      subscriptionSource: "polar",
      canManageManualSubscription: false,
    });

    const freeOnly = listAdminUsers({ plan: "free" }, { service, now });
    expect(freeOnly.items.map((u) => u.userId).sort()).toEqual(["u-alice", "u-expired"]);
  });

  it("grants unlimited and time-limited manual Pro and revokes it", async () => {
    const { service } = await fixture();
    service.syncUser({
      userId: "u-manual",
      email: "manual@example.com",
      name: "Manual User",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });

    const unlimited = grantManualProSubscription("u-manual", { expiresAt: null }, { service, now });
    expect(unlimited).toMatchObject({
      userId: "u-manual",
      effectivePlan: "pro",
      subscriptionSource: "manual",
      subscriptionStatus: "active",
      currentPeriodEnd: null,
      canManageManualSubscription: true,
    });
    expect(service.getUserEntitlement("u-manual", now).plan).toBe("pro");

    const timed = grantManualProSubscription("u-manual", { expiresAt: "2026-08-15" }, { service, now });
    expect(timed).toMatchObject({
      effectivePlan: "pro",
      subscriptionSource: "manual",
      currentPeriodEnd: "2026-08-15T14:59:59.999Z",
    });
    expect(service.getUserEntitlement("u-manual", new Date("2026-08-15T15:00:00.000Z")).plan).toBe("free");

    const revoked = revokeManualProSubscription("u-manual", { service, now });
    expect(revoked).toMatchObject({
      effectivePlan: "free",
      subscriptionSource: "none",
      subscriptionStatus: "revoked",
      currentPeriodEnd: null,
    });
    expect(service.getUserEntitlement("u-manual", now).plan).toBe("free");
  });

  it("rejects manual grant/revoke with 409 for active or grace Polar subscriptions, and allows after Polar revocation", async () => {
    const { service } = await fixture();
    service.syncUser({
      userId: "u-polar",
      email: "polar@example.com",
      name: "Polar User",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });

    service.upsertSubscription({
      userId: "u-polar",
      plan: "pro",
      billingInterval: "month",
      status: "active",
      polarCustomerId: "cus_1",
      polarSubscriptionId: "sub_1",
      polarProductId: "prod_1",
      currentPeriodEnd: "2026-07-01T00:00:00.000Z",
    });

    expect(() => grantManualProSubscription("u-polar", { expiresAt: null }, { service, now })).toThrowError(
      expect.objectContaining({ status: 409, code: "polar_subscription_conflict" }),
    );
    expect(() => revokeManualProSubscription("u-polar", { service, now })).toThrowError(
      expect.objectContaining({ status: 409, code: "polar_subscription_conflict" }),
    );

    // Grace period canceled Polar subscription still conflicts
    service.upsertSubscription({
      userId: "u-polar",
      plan: "pro",
      billingInterval: "month",
      status: "canceled",
      polarCustomerId: "cus_1",
      polarSubscriptionId: "sub_1",
      polarProductId: "prod_1",
      currentPeriodEnd: "2026-07-01T00:00:00.000Z",
      cancelAtPeriodEnd: true,
    });
    expect(() => grantManualProSubscription("u-polar", { expiresAt: null }, { service, now })).toThrowError(
      expect.objectContaining({ status: 409, code: "polar_subscription_conflict" }),
    );

    // Once revoked, manual Pro can be granted and preserves polarCustomerId while clearing polarSubscriptionId
    service.upsertSubscription({
      userId: "u-polar",
      plan: "free",
      billingInterval: "month",
      status: "revoked",
      polarCustomerId: "cus_1",
      polarSubscriptionId: "sub_1",
      polarProductId: "prod_1",
      currentPeriodEnd: "2026-05-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
    });
    // Revoking a user without a manual subscription does not mutate revoked Polar metadata or create a revoked row
    const untouchedPolar = revokeManualProSubscription("u-polar", { service, now });
    expect(untouchedPolar.effectivePlan).toBe("free");
    expect(service.getSubscription("u-polar")?.polarSubscriptionId).toBe("sub_1");

    const granted = grantManualProSubscription("u-polar", { expiresAt: null }, { service, now });
    expect(granted).toMatchObject({
      effectivePlan: "pro",
      subscriptionSource: "manual",
      canManageManualSubscription: true,
    });
    expect(service.getSubscription("u-polar")?.polarCustomerId).toBe("cus_1");
    expect(service.getSubscription("u-polar")?.polarSubscriptionId).toBeNull();
  });

  it("returns 404 when target user does not exist", async () => {
    const { service } = await fixture();
    expect(() => grantManualProSubscription("missing", { expiresAt: null }, { service, now })).toThrowError(
      expect.objectContaining({ status: 404, code: "user_not_found" }),
    );
    expect(() => revokeManualProSubscription("missing", { service, now })).toThrowError(
      expect.objectContaining({ status: 404, code: "user_not_found" }),
    );
  });
});
