import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  grantManualProSubscription: vi.fn(),
  revokeManualProSubscription: vi.fn(),
}));

vi.mock("@/lib/admin", () => ({
  ADMIN_NO_STORE_HEADERS: { "Cache-Control": "no-store" },
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/lib/admin-users", async () => {
  const actual = await vi.importActual<typeof import("@/lib/admin-users")>("@/lib/admin-users");
  return {
    ...actual,
    grantManualProSubscription: mocks.grantManualProSubscription,
    revokeManualProSubscription: mocks.revokeManualProSubscription,
  };
});

import { AdminSubscriptionError } from "@/lib/admin-users";
import { DELETE, PUT } from "./route";

const context = (userId: string) => ({ params: Promise.resolve({ userId }) });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("/api/admin/users/[userId]/subscription", () => {
  it("propagates 401/403/503 from requireAdmin", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({
      ok: false,
      response: NextResponse.json({ error: "인증이 필요합니다." }, { status: 401, headers: { "Cache-Control": "no-store" } }),
    });
    const res = await PUT(
      new Request("http://localhost/api/admin/users/u-1/subscription", {
        method: "PUT",
        body: JSON.stringify({ plan: "pro", expiresAt: null }),
      }),
      context("u-1"),
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("validates PUT request body and maps service errors", async () => {
    mocks.requireAdmin.mockResolvedValue({ ok: true, identity: { userId: "admin-1" } });

    const invalidJson = await PUT(
      new Request("http://localhost/api/admin/users/u-1/subscription", { method: "PUT", body: "{not-json" }),
      context("u-1"),
    );
    expect(invalidJson.status).toBe(400);

    const wrongPlan = await PUT(
      new Request("http://localhost/api/admin/users/u-1/subscription", {
        method: "PUT",
        body: JSON.stringify({ plan: "free" }),
      }),
      context("u-1"),
    );
    expect(wrongPlan.status).toBe(400);

    mocks.grantManualProSubscription.mockImplementationOnce(() => {
      throw new AdminSubscriptionError("polar_subscription_conflict", "conflict", 409);
    });
    const conflict = await PUT(
      new Request("http://localhost/api/admin/users/u-polar/subscription", {
        method: "PUT",
        body: JSON.stringify({ plan: "pro", expiresAt: null }),
      }),
      context("u-polar"),
    );
    expect(conflict.status).toBe(409);
    expect(conflict.headers.get("cache-control")).toBe("no-store");

    mocks.grantManualProSubscription.mockReturnValueOnce({ userId: "u-1", effectivePlan: "pro" });
    const ok = await PUT(
      new Request("http://localhost/api/admin/users/u-1/subscription", {
        method: "PUT",
        body: JSON.stringify({ plan: "pro", expiresAt: "2027-01-01" }),
      }),
      context("u-1"),
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(mocks.grantManualProSubscription).toHaveBeenLastCalledWith("u-1", { expiresAt: "2027-01-01" });
    expect(await ok.json()).toEqual({ user: { userId: "u-1", effectivePlan: "pro" } });
  });

  it("handles DELETE revocation and maps 404/409 errors", async () => {
    mocks.requireAdmin.mockResolvedValue({ ok: true, identity: { userId: "admin-1" } });

    mocks.revokeManualProSubscription.mockImplementationOnce(() => {
      throw new AdminSubscriptionError("polar_subscription_conflict", "conflict", 409);
    });
    const conflict = await DELETE(
      new Request("http://localhost/api/admin/users/u-polar/subscription", { method: "DELETE" }),
      context("u-polar"),
    );
    expect(conflict.status).toBe(409);
    expect(conflict.headers.get("cache-control")).toBe("no-store");

    mocks.revokeManualProSubscription.mockReturnValueOnce({ userId: "u-1", effectivePlan: "free" });
    const ok = await DELETE(
      new Request("http://localhost/api/admin/users/u-1/subscription", { method: "DELETE" }),
      context("u-1"),
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(await ok.json()).toEqual({ user: { userId: "u-1", effectivePlan: "free" } });
  });
});
