import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BillingConfigurationError,
  isBillingInterval,
  mapPolarSubscriptionStatus,
  resolveBillingIntervalFromProductId,
  resolvePolarConfig,
  resolvePolarProductId,
} from "./polar";

const VALID_ENV = {
  POLAR_ACCESS_TOKEN: "polar_oat_test_123",
  POLAR_WEBHOOK_SECRET: "whsec_dGVzdF9zZWNyZXRfa2V5XzEyMzQ1Njc4OTA=",
  POLAR_PRO_MONTHLY_PRODUCT_ID: "prod_monthly_123",
  POLAR_PRO_YEARLY_PRODUCT_ID: "prod_yearly_456",
};

describe("Polar billing config and helpers", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("resolves valid Polar config with sandbox default", () => {
    const config = resolvePolarConfig(VALID_ENV);
    expect(config).toEqual({
      accessToken: "polar_oat_test_123",
      webhookSecret: "whsec_dGVzdF9zZWNyZXRfa2V5XzEyMzQ1Njc4OTA=",
      environment: "sandbox",
      proMonthlyProductId: "prod_monthly_123",
      proYearlyProductId: "prod_yearly_456",
    });
  });

  it("accepts production environment", () => {
    const config = resolvePolarConfig({
      ...VALID_ENV,
      POLAR_ENVIRONMENT: "production",
    });
    expect(config.environment).toBe("production");
  });

  it("throws BillingConfigurationError when required env vars are missing", () => {
    expect(() => resolvePolarConfig({})).toThrow(BillingConfigurationError);
    expect(() => resolvePolarConfig({ POLAR_ACCESS_TOKEN: "polar_oat_only" })).toThrow(
      /POLAR_WEBHOOK_SECRET/,
    );
  });

  it("throws BillingConfigurationError on invalid POLAR_ENVIRONMENT", () => {
    expect(() =>
      resolvePolarConfig({
        ...VALID_ENV,
        POLAR_ENVIRONMENT: "staging",
      }),
    ).toThrow(BillingConfigurationError);
  });

  it("validates billing intervals and maps them strictly to allowed product IDs", () => {
    const config = resolvePolarConfig(VALID_ENV);
    expect(isBillingInterval("month")).toBe(true);
    expect(isBillingInterval("year")).toBe(true);
    expect(isBillingInterval("week")).toBe(false);
    expect(isBillingInterval("prod_arbitrary")).toBe(false);
    expect(isBillingInterval(null)).toBe(false);

    expect(resolvePolarProductId("month", config)).toBe("prod_monthly_123");
    expect(resolvePolarProductId("year", config)).toBe("prod_yearly_456");
    expect(resolveBillingIntervalFromProductId("prod_monthly_123", config)).toBe("month");
    expect(resolveBillingIntervalFromProductId("prod_yearly_456", config)).toBe("year");
    expect(resolveBillingIntervalFromProductId("prod_other", config)).toBeNull();
  });

  it("maps Polar subscription statuses to local subscription statuses", () => {
    expect(mapPolarSubscriptionStatus("active")).toBe("active");
    expect(mapPolarSubscriptionStatus("trialing")).toBe("trialing");
    expect(mapPolarSubscriptionStatus("past_due")).toBe("past_due");
    expect(mapPolarSubscriptionStatus("unpaid")).toBe("past_due");
    expect(mapPolarSubscriptionStatus("canceled")).toBe("canceled");
    expect(mapPolarSubscriptionStatus("paused")).toBe("canceled");
    expect(mapPolarSubscriptionStatus("incomplete")).toBe("incomplete");
    expect(mapPolarSubscriptionStatus("incomplete_expired")).toBe("incomplete");
    expect(mapPolarSubscriptionStatus("unknown_status")).toBe("none");
  });
});
