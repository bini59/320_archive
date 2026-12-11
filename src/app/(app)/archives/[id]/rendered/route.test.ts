import { beforeEach, describe, expect, it, vi } from "vitest";

const findOwnedContent = vi.fn();
const findById = vi.fn();
const verifySession = vi.fn();
const verifyAdminToken = vi.fn();
vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/auth", () => ({
  AuthConfigurationError: class AuthConfigurationError extends Error {},
  AuthUnavailableError: class AuthUnavailableError extends Error {},
  verifySession,
}));
vi.mock("@/lib/admin", () => ({ ADMIN_COOKIE: "archive_admin", verifyAdminToken }));
vi.mock("@/lib/archive/service", () => ({ getArchiveService: () => ({ findOwnedContent, findById }) }));

const ID = "123e4567-e89b-42d3-a456-426614174000";

async function request(id = ID, cookie?: string) {
  const { GET } = await import("./route");
  return GET(new Request(`http://localhost/archives/${id}/rendered`, { headers: cookie ? { cookie } : undefined }), { params: Promise.resolve({ id }) });
}

describe("GET /archives/[id]/rendered", () => {
  beforeEach(() => {
    findOwnedContent.mockReset();
    findById.mockReset();
    verifySession.mockReset();
    verifyAdminToken.mockReset().mockReturnValue(false);
  });

  it("returns 401 without an authenticated session", async () => {
    verifySession.mockResolvedValue(null);
    expect((await request()).status).toBe(401);
    expect(findOwnedContent).not.toHaveBeenCalled();
  });

  it("serves rendered HTML with self-hosted style/font and no-script CSP for owner", async () => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedContent.mockResolvedValue({
      archive: { id: ID, status: "saved", snapshot: {} },
      content: { kind: "rendered", bytes: Buffer.from("<html>hydrated</html>") },
    });

    const response = await request(ID, "sid=session-1");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<html>hydrated</html>");
    expect(response.headers.get("content-security-policy")).toContain("style-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("font-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("script-src 'none'");
    expect(response.headers.get("content-security-policy")).toContain("connect-src 'none'");
    expect(response.headers.get("content-security-policy")).toContain("sandbox allow-same-origin");
    expect(findOwnedContent).toHaveBeenCalledWith("owner-1", ID, "rendered");
  });

  it("does not expose a missing legacy rendered snapshot or another user's archive", async () => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedContent.mockResolvedValue(null);
    expect((await request(ID, "sid=session-1")).status).toBe(404);
  });

  it("rejects invalid IDs before storage lookup", async () => {
    expect((await request("../snapshot.json")).status).toBe(404);
    expect(findOwnedContent).not.toHaveBeenCalled();
  });
});
