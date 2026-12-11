import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listAdminUsers: vi.fn(),
}));

vi.mock("@/lib/admin", () => ({
  ADMIN_NO_STORE_HEADERS: { "Cache-Control": "no-store" },
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/lib/admin-users", async () => {
  const actual = await vi.importActual<typeof import("@/lib/admin-users")>("@/lib/admin-users");
  return {
    ...actual,
    listAdminUsers: mocks.listAdminUsers,
  };
});

import { GET } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/admin/users", () => {
  it("propagates auth errors from requireAdmin", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({
      ok: false,
      response: NextResponse.json({ error: "관리 권한이 필요합니다." }, { status: 403, headers: { "Cache-Control": "no-store" } }),
    });
    const res = await GET(new Request("http://localhost/api/admin/users"));
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("validates query parameters and returns paginated users with no-store header", async () => {
    mocks.requireAdmin.mockResolvedValue({ ok: true, identity: { userId: "admin-1" } });

    const badPlan = await GET(new Request("http://localhost/api/admin/users?plan=enterprise"));
    expect(badPlan.status).toBe(400);
    expect(badPlan.headers.get("cache-control")).toBe("no-store");

    const badPage = await GET(new Request("http://localhost/api/admin/users?page=0"));
    expect(badPage.status).toBe(400);

    mocks.listAdminUsers.mockReturnValueOnce({
      items: [],
      total: 0,
      page: 2,
      pageSize: 10,
      pageCount: 0,
    });
    const ok = await GET(new Request("http://localhost/api/admin/users?q=alice&plan=pro&page=2&pageSize=10"));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(mocks.listAdminUsers).toHaveBeenCalledWith({
      q: "alice",
      plan: "pro",
      page: 2,
      pageSize: 10,
    });
    expect(await ok.json()).toEqual({ items: [], total: 0, page: 2, pageSize: 10, pageCount: 0 });
  });
});
