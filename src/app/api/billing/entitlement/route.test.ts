import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthConfigurationError, AuthUnavailableError } from "@/lib/auth";
import { getPlanLimits } from "@/lib/billing/plans";

const mocks = vi.hoisted(() => ({
  cookiesGet: vi.fn(),
  verifySession: vi.fn(),
  getUserEntitlement: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookiesGet })),
}));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    verifySession: mocks.verifySession,
  };
});

vi.mock("@/lib/archive/service", () => ({
  getArchiveService: () => ({
    getUserEntitlement: mocks.getUserEntitlement,
  }),
}));

const { GET } = await import("./route");

describe("GET /api/billing/entitlement", () => {
  beforeEach(() => {
    mocks.cookiesGet.mockReset();
    mocks.verifySession.mockReset();
    mocks.getUserEntitlement.mockReset();
    mocks.cookiesGet.mockReturnValue({ value: "sid-1" });
  });

  it("returns 401 when unauthenticated or membership is inactive", async () => {
    mocks.verifySession.mockResolvedValue(null);
    const res1 = await GET();
    expect(res1.status).toBe(401);
    expect(res1.headers.get("cache-control")).toBe("private, no-store");

    mocks.verifySession.mockResolvedValue({
      userId: "user-1",
      email: null,
      name: null,
      avatarUrl: null,
      membership: { role: "member", status: "suspended" },
    });
    const res2 = await GET();
    expect(res2.status).toBe(401);
  });

  it("returns 503 when auth is unconfigured or unavailable", async () => {
    mocks.verifySession.mockRejectedValue(new AuthConfigurationError("missing"));
    expect((await GET()).status).toBe(503);

    mocks.verifySession.mockRejectedValue(new AuthUnavailableError("down"));
    expect((await GET()).status).toBe(503);
  });

  it("returns sanitized client billing state for authenticated user", async () => {
    mocks.verifySession.mockResolvedValue({
      userId: "user-42",
      email: "user42@example.test",
      name: "User 42",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });
    mocks.getUserEntitlement.mockReturnValue({
      plan: "pro",
      subscription: {
        userId: "user-42",
        plan: "pro",
        billingInterval: "month",
        status: "active",
        polarCustomerId: "cus_private",
        polarSubscriptionId: "sub_private",
        polarProductId: "prod_private",
        currentPeriodEnd: "2027-01-01T00:00:00.000Z",
        cancelAtPeriodEnd: false,
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
      usage: { archiveCount: 5, storedBytes: 1024 * 1024, folderCount: 2 },
      limits: getPlanLimits("pro"),
    });

    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.plan).toBe("pro");
    expect(body.usage).toEqual({ archiveCount: 5, storedBytes: 1024 * 1024, folderCount: 2 });
    expect(body.subscription.source).toBe("polar");
    expect(body.subscription.hasPortalCustomer).toBe(true);
    expect(body.subscription.polarCustomerId).toBeUndefined();
  });
});
