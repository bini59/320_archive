import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAuthenticatedSession: vi.fn(),
  currentAppOrigin: vi.fn(),
  checkoutCreate: vi.fn(),
}));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    requireAuthenticatedSession: mocks.requireAuthenticatedSession,
    currentAppOrigin: mocks.currentAppOrigin,
  };
});

vi.mock("@/lib/billing/polar", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/polar")>();
  return {
    ...actual,
    createPolarClient: vi.fn(() => ({
      checkouts: { create: mocks.checkoutCreate },
    })),
  };
});

const { GET } = await import("./route");

function stubPolarEnv() {
  vi.stubEnv("POLAR_ACCESS_TOKEN", "polar_oat_test");
  vi.stubEnv("POLAR_WEBHOOK_SECRET", "whsec_test");
  vi.stubEnv("POLAR_ENVIRONMENT", "sandbox");
  vi.stubEnv("POLAR_PRO_MONTHLY_PRODUCT_ID", "prod_month");
  vi.stubEnv("POLAR_PRO_YEARLY_PRODUCT_ID", "prod_year");
}

describe("GET /api/billing/checkout", () => {
  beforeEach(() => {
    mocks.requireAuthenticatedSession.mockReset();
    mocks.currentAppOrigin.mockReset();
    mocks.checkoutCreate.mockReset();
    mocks.currentAppOrigin.mockResolvedValue("https://archive.example.test");
    stubPolarEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects missing or invalid interval before auth or Polar calls", async () => {
    const resMissing = await GET(new Request("https://archive.example.test/api/billing/checkout"));
    expect(resMissing.status).toBe(400);

    const resInjected = await GET(
      new Request("https://archive.example.test/api/billing/checkout?interval=prod_arbitrary"),
    );
    expect(resInjected.status).toBe(400);
    expect(mocks.requireAuthenticatedSession).not.toHaveBeenCalled();
    expect(mocks.checkoutCreate).not.toHaveBeenCalled();
  });

  it("propagates unauthenticated redirect with return_to preserved", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    mocks.requireAuthenticatedSession.mockRejectedValue(redirectError);

    await expect(
      GET(new Request("https://archive.example.test/api/billing/checkout?interval=year")),
    ).rejects.toBe(redirectError);

    expect(mocks.requireAuthenticatedSession).toHaveBeenCalledWith("/api/billing/checkout?interval=year");
    expect(mocks.checkoutCreate).not.toHaveBeenCalled();
  });

  it("creates a monthly Polar checkout with fixed server-side customer and URLs and redirects 302", async () => {
    mocks.requireAuthenticatedSession.mockResolvedValue({
      userId: "user-42",
      email: "user42@example.test",
      name: "User 42",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    mocks.checkoutCreate.mockResolvedValue({
      id: "chk_123",
      url: "https://sandbox-api.polar.sh/checkout/chk_123",
    });

    const response = await GET(
      new Request("https://archive.example.test/api/billing/checkout?interval=month"),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://sandbox-api.polar.sh/checkout/chk_123");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.checkoutCreate).toHaveBeenCalledWith({
      products: ["prod_month"],
      external_customer_id: "user-42",
      customer_email: "user42@example.test",
      success_url: "https://archive.example.test/settings?checkout=success&checkout_id={CHECKOUT_ID}",
      return_url: "https://archive.example.test/settings#billing",
    });
  });

  it("maps yearly interval to the yearly product ID", async () => {
    mocks.requireAuthenticatedSession.mockResolvedValue({
      userId: "user-99",
      email: null,
      name: null,
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    mocks.checkoutCreate.mockResolvedValue({
      id: "chk_year",
      url: "https://sandbox-api.polar.sh/checkout/chk_year",
    });

    const response = await GET(
      new Request("https://archive.example.test/api/billing/checkout?interval=year"),
    );

    expect(response.status).toBe(302);
    expect(mocks.checkoutCreate).toHaveBeenCalledWith({
      products: ["prod_year"],
      external_customer_id: "user-99",
      success_url: "https://archive.example.test/settings?checkout=success&checkout_id={CHECKOUT_ID}",
      return_url: "https://archive.example.test/settings#billing",
    });
  });

  it("returns 503 when Polar billing environment variables are missing", async () => {
    vi.stubEnv("POLAR_ACCESS_TOKEN", "");
    mocks.requireAuthenticatedSession.mockResolvedValue({
      userId: "user-42",
      email: "user42@example.test",
      name: null,
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });

    const response = await GET(
      new Request("https://archive.example.test/api/billing/checkout?interval=month"),
    );

    expect(response.status).toBe(503);
    expect(mocks.checkoutCreate).not.toHaveBeenCalled();
  });
});
