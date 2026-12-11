import { describe, expect, it } from "vitest";
import {
  getPlanLimits,
  getSubscriptionSource,
  isActivePolarSubscription,
  PLAN_LIMITS,
  resolveEffectivePlan,
  type SubscriptionStatus,
} from "./plans";

describe("billing plan limits", () => {
  it("defines expected limits for free and pro plans", () => {
    expect(getPlanLimits("free")).toEqual({
      maxArchives: 30,
      maxStorageBytes: 200 * 1024 * 1024,
      maxFolders: 3,
      renderedCaptureEnabled: false,
      maxAssetTotalBytes: 10 * 1024 * 1024,
      rateLimitPerWindow: 5,
    });
    expect(getPlanLimits("pro")).toEqual({
      maxArchives: null,
      maxStorageBytes: 5 * 1024 * 1024 * 1024,
      maxFolders: null,
      renderedCaptureEnabled: true,
      maxAssetTotalBytes: 50 * 1024 * 1024,
      rateLimitPerWindow: 30,
    });
    expect(PLAN_LIMITS.free).toBe(getPlanLimits("free"));
    expect(PLAN_LIMITS.pro).toBe(getPlanLimits("pro"));
  });
});

describe("resolveEffectivePlan", () => {
  const now = new Date("2026-06-01T00:00:00.000Z");
  const future = "2026-06-15T00:00:00.000Z";
  const exact = "2026-06-01T00:00:00.000Z";
  const past = "2026-05-31T23:59:59.999Z";

  it("returns free when subscription is missing", () => {
    expect(resolveEffectivePlan(null, now)).toBe("free");
    expect(resolveEffectivePlan(undefined, now)).toBe("free");
  });

  it("returns pro for active and trialing pro subscriptions when unexpired or unlimited", () => {
    expect(resolveEffectivePlan({ plan: "pro", status: "active", currentPeriodEnd: null }, now)).toBe("pro");
    expect(resolveEffectivePlan({ plan: "pro", status: "active", currentPeriodEnd: future }, now)).toBe("pro");
    expect(resolveEffectivePlan({ plan: "pro", status: "trialing", currentPeriodEnd: null }, now)).toBe("pro");
    expect(resolveEffectivePlan({ plan: "pro", status: "trialing", currentPeriodEnd: future }, now)).toBe("pro");
  });

  it("returns free for active or trialing subscriptions whose currentPeriodEnd has elapsed or is invalid", () => {
    expect(resolveEffectivePlan({ plan: "pro", status: "active", currentPeriodEnd: exact }, now)).toBe("free");
    expect(resolveEffectivePlan({ plan: "pro", status: "active", currentPeriodEnd: past }, now)).toBe("free");
    expect(resolveEffectivePlan({ plan: "pro", status: "active", currentPeriodEnd: "not-a-date" }, now)).toBe("free");
    expect(resolveEffectivePlan({ plan: "pro", status: "trialing", currentPeriodEnd: past }, now)).toBe("free");
  });

  it("returns pro during canceled grace period and free at or after period end", () => {
    expect(resolveEffectivePlan({ plan: "pro", status: "canceled", currentPeriodEnd: future }, now)).toBe("pro");
    expect(resolveEffectivePlan({ plan: "pro", status: "canceled", currentPeriodEnd: future }, now.getTime())).toBe("pro");
    expect(resolveEffectivePlan({ plan: "pro", status: "canceled", currentPeriodEnd: exact }, now)).toBe("free");
    expect(resolveEffectivePlan({ plan: "pro", status: "canceled", currentPeriodEnd: past }, now)).toBe("free");
    expect(resolveEffectivePlan({ plan: "pro", status: "canceled", currentPeriodEnd: null }, now)).toBe("free");
    expect(resolveEffectivePlan({ plan: "pro", status: "canceled", currentPeriodEnd: "not-a-date" }, now)).toBe("free");
  });

  it.each<SubscriptionStatus>(["past_due", "revoked", "incomplete", "none"])(
    "returns free for %s status even with future currentPeriodEnd",
    (status) => {
      expect(resolveEffectivePlan({ plan: "pro", status, currentPeriodEnd: future }, now)).toBe("free");
    },
  );

  it("returns free when stored plan is explicitly free", () => {
    expect(resolveEffectivePlan({ plan: "free", status: "active", currentPeriodEnd: future }, now)).toBe("free");
  });
});

describe("subscription source and active Polar detection", () => {
  const now = new Date("2026-06-01T00:00:00.000Z");
  const future = "2026-06-15T00:00:00.000Z";
  const past = "2026-05-31T23:59:59.999Z";

  it("distinguishes polar, manual, and none subscription sources", () => {
    expect(getSubscriptionSource(null)).toBe("none");
    expect(getSubscriptionSource({ polarSubscriptionId: "sub_123", plan: "pro", status: "active" })).toBe("polar");
    expect(getSubscriptionSource({ polarSubscriptionId: null, plan: "pro", status: "active" })).toBe("manual");
    expect(getSubscriptionSource({ polarSubscriptionId: null, plan: "free", status: "revoked" })).toBe("none");
    expect(getSubscriptionSource({ polarSubscriptionId: null, plan: "free", status: "none" })).toBe("none");
  });

  it("identifies active, grace-period, and past_due Polar subscriptions only", () => {
    expect(isActivePolarSubscription({ polarSubscriptionId: "sub_1", plan: "pro", status: "active", currentPeriodEnd: future }, now)).toBe(true);
    expect(isActivePolarSubscription({ polarSubscriptionId: "sub_1", plan: "pro", status: "canceled", currentPeriodEnd: future }, now)).toBe(true);
    expect(isActivePolarSubscription({ polarSubscriptionId: "sub_1", plan: "pro", status: "past_due", currentPeriodEnd: past }, now)).toBe(true);
    expect(isActivePolarSubscription({ polarSubscriptionId: "sub_1", plan: "pro", status: "canceled", currentPeriodEnd: past }, now)).toBe(false);
    expect(isActivePolarSubscription({ polarSubscriptionId: "sub_1", plan: "free", status: "revoked", currentPeriodEnd: past }, now)).toBe(false);
    expect(isActivePolarSubscription({ polarSubscriptionId: null, plan: "pro", status: "active", currentPeriodEnd: null }, now)).toBe(false);
    expect(isActivePolarSubscription(null, now)).toBe(false);
  });
});
