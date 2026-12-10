import { describe, expect, it } from "vitest";
import { getPlanLimits, type UserEntitlement } from "./plans";
import {
  BILLING_PRICING,
  checkoutHref,
  computeUsagePercent,
  describePlan,
  formatBillingDate,
  formatStorageBytes,
  toClientBillingState,
  usageLevel,
} from "./presentation";

describe("billing presentation helpers", () => {
  it("formats storage bytes cleanly across B, KB, MB, and GB", () => {
    expect(formatStorageBytes(0)).toBe("0 B");
    expect(formatStorageBytes(-10)).toBe("0 B");
    expect(formatStorageBytes(512)).toBe("512 B");
    expect(formatStorageBytes(1536)).toBe("1.5 KB");
    expect(formatStorageBytes(200 * 1024 * 1024)).toBe("200 MB");
    expect(formatStorageBytes(Math.round(12.5 * 1024 * 1024))).toBe("12.5 MB");
    expect(formatStorageBytes(5 * 1024 * 1024 * 1024)).toBe("5 GB");
    expect(formatStorageBytes(Math.round(1.25 * 1024 * 1024 * 1024))).toBe("1.25 GB");
  });

  it("computes usage percentage and warning levels", () => {
    expect(computeUsagePercent(10, null)).toBeNull();
    expect(computeUsagePercent(0, 30)).toBe(0);
    expect(computeUsagePercent(15, 30)).toBe(50);
    expect(computeUsagePercent(35, 30)).toBe(100);

    expect(usageLevel(null)).toBe("normal");
    expect(usageLevel(79)).toBe("normal");
    expect(usageLevel(80)).toBe("warn");
    expect(usageLevel(99)).toBe("warn");
    expect(usageLevel(100)).toBe("danger");
  });

  it("describes free, monthly pro, yearly pro, canceling, and past_due plans", () => {
    expect(describePlan({ plan: "free", subscription: null })).toEqual({
      plan: "free",
      badgeLabel: "Free",
      isCanceling: false,
      isPastDue: false,
      periodEndFormatted: null,
    });

    const proMonthly = describePlan({
      plan: "pro",
      subscription: {
        plan: "pro",
        billingInterval: "month",
        status: "active",
        currentPeriodEnd: "2027-01-15T00:00:00.000Z",
        cancelAtPeriodEnd: false,
        hasPortalCustomer: true,
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
    });
    expect(proMonthly.badgeLabel).toBe("Pro · 월간");
    expect(proMonthly.isCanceling).toBe(false);
    expect(proMonthly.isPastDue).toBe(false);
    expect(proMonthly.periodEndFormatted).toBeTruthy();

    const proYearlyCanceling = describePlan({
      plan: "pro",
      subscription: {
        plan: "pro",
        billingInterval: "year",
        status: "active",
        currentPeriodEnd: "2027-06-01T00:00:00.000Z",
        cancelAtPeriodEnd: true,
        hasPortalCustomer: true,
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
    });
    expect(proYearlyCanceling.badgeLabel).toBe("Pro · 연간");
    expect(proYearlyCanceling.isCanceling).toBe(true);

    const pastDue = describePlan({
      plan: "free",
      subscription: {
        plan: "pro",
        billingInterval: "month",
        status: "past_due",
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        hasPortalCustomer: true,
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
    });
    expect(pastDue.isPastDue).toBe(true);
  });

  it("sanitizes internal Polar IDs when converting entitlement to client state", () => {
    const entitlement: UserEntitlement = {
      plan: "pro",
      subscription: {
        userId: "user-1",
        plan: "pro",
        billingInterval: "year",
        status: "active",
        polarCustomerId: "cus_secret_123",
        polarSubscriptionId: "sub_secret_456",
        polarProductId: "prod_secret_789",
        currentPeriodEnd: "2027-01-01T00:00:00.000Z",
        cancelAtPeriodEnd: false,
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
      usage: { archiveCount: 12, storedBytes: 1024, folderCount: 4 },
      limits: getPlanLimits("pro"),
    };

    const client = toClientBillingState(entitlement);
    expect(client.plan).toBe("pro");
    expect(client.subscription?.hasPortalCustomer).toBe(true);
    expect(client.subscription).not.toHaveProperty("polarCustomerId");
    expect(client.subscription).not.toHaveProperty("polarSubscriptionId");
    expect(client.subscription).not.toHaveProperty("polarProductId");
  });

  it("builds checkout URLs and formats dates safely", () => {
    expect(checkoutHref("month")).toBe("/api/billing/checkout?interval=month");
    expect(checkoutHref("year")).toBe("/api/billing/checkout?interval=year");
    expect(BILLING_PRICING.proMonthlyUsd).toBe(6);
    expect(BILLING_PRICING.proYearlyUsd).toBe(58);
    expect(formatBillingDate("not-a-date")).toBeNull();
    expect(formatBillingDate(null)).toBeNull();
  });
});
