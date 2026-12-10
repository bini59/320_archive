import { PolarClientError } from "@polar-sh/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAuthenticatedSession: vi.fn(),
  currentAppOrigin: vi.fn(),
  getSubscription: vi.fn(),
  getExternalCustomer: vi.fn(),
  createCustomerSession: vi.fn(),
}));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    requireAuthenticatedSession: mocks.requireAuthenticatedSession,
    currentAppOrigin: mocks.currentAppOrigin,
  };
});

vi.mock("@/lib/archive/service", () => ({
  getArchiveService: () => ({
    getSubscription: mocks.getSubscription,
  }),
}));

vi.mock("@/lib/billing/polar", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/billing/polar")>();
  return {
    ...actual,
    createPolarClient: vi.fn(() => ({
      customers: { getExternal: mocks.getExternalCustomer },
      customerSessions: { create: mocks.createCustomerSession },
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

describe("GET /api/billing/portal", () => {
  beforeEach(() => {
    mocks.requireAuthenticatedSession.mockReset();
    mocks.currentAppOrigin.mockReset();
    mocks.getSubscription.mockReset();
    mocks.getExternalCustomer.mockReset();
    mocks.createCustomerSession.mockReset();
    mocks.currentAppOrigin.mockResolvedValue("https://archive.example.test");
    stubPolarEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("propagates unauthenticated redirect with return_to preserved", async () => {
    const redirectError = new Error("NEXT_REDIRECT");
    mocks.requireAuthenticatedSession.mockRejectedValue(redirectError);

    await expect(GET()).rejects.toBe(redirectError);
    expect(mocks.requireAuthenticatedSession).toHaveBeenCalledWith("/api/billing/portal");
    expect(mocks.createCustomerSession).not.toHaveBeenCalled();
  });

  it("creates a customer portal session using polarCustomerId from DB and redirects 302", async () => {
    mocks.requireAuthenticatedSession.mockResolvedValue({
      userId: "user-1",
      email: "user1@example.test",
      name: "User 1",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    mocks.getSubscription.mockReturnValue({ polarCustomerId: "cus_db_1" });
    mocks.createCustomerSession.mockResolvedValue({
      customer_portal_url: "https://sandbox.polar.sh/portal/session_1",
    });

    const response = await GET();

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://sandbox.polar.sh/portal/session_1");
    expect(mocks.getExternalCustomer).not.toHaveBeenCalled();
    expect(mocks.createCustomerSession).toHaveBeenCalledWith({
      customer_id: "cus_db_1",
      return_url: "https://archive.example.test/app/settings",
    });
  });

  it("falls back to Polar externalCustomerId lookup when DB has no polarCustomerId", async () => {
    mocks.requireAuthenticatedSession.mockResolvedValue({
      userId: "user-2",
      email: "user2@example.test",
      name: "User 2",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    mocks.getSubscription.mockReturnValue(null);
    mocks.getExternalCustomer.mockResolvedValue({ id: "cus_ext_2" });
    mocks.createCustomerSession.mockResolvedValue({
      customer_portal_url: "https://sandbox.polar.sh/portal/session_2",
    });

    const response = await GET();

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://sandbox.polar.sh/portal/session_2");
    expect(mocks.getExternalCustomer).toHaveBeenCalledWith("user-2");
    expect(mocks.createCustomerSession).toHaveBeenCalledWith({
      customer_id: "cus_ext_2",
      return_url: "https://archive.example.test/app/settings",
    });
  });

  it("returns 404 when customer is not found in DB or Polar", async () => {
    mocks.requireAuthenticatedSession.mockResolvedValue({
      userId: "user-3",
      email: "user3@example.test",
      name: null,
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    mocks.getSubscription.mockReturnValue(null);
    mocks.getExternalCustomer.mockRejectedValue(new PolarClientError(404, { detail: "Not found" }));

    const response = await GET();

    expect(response.status).toBe(404);
    expect(mocks.createCustomerSession).not.toHaveBeenCalled();
  });

  it("returns 503 when Polar billing is not configured", async () => {
    vi.stubEnv("POLAR_ACCESS_TOKEN", "");
    mocks.requireAuthenticatedSession.mockResolvedValue({
      userId: "user-1",
      email: null,
      name: null,
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });

    const response = await GET();
    expect(response.status).toBe(503);
  });
});
