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
vi.mock("@/lib/archive/service", () => ({
  getArchiveService: () => ({ findOwnedContent, findById }),
}));

const VALID_ID = "123e4567-e89b-42d3-a456-426614174000";

async function request(id: string, cookie?: string) {
  const routeModule = "./route";
  const { GET } = await import(routeModule);
  return GET(new Request(`http://localhost/archives/${encodeURIComponent(id)}/original`, { headers: cookie ? { cookie } : undefined }), {
    params: Promise.resolve({ id }),
  });
}

describe("GET /archives/[id]/original", () => {
  beforeEach(() => {
    findOwnedContent.mockReset();
    findById.mockReset();
    verifySession.mockReset();
    verifyAdminToken.mockReset().mockReturnValue(false);
  });

  it("returns 401 without an authenticated session or admin cookie", async () => {
    verifySession.mockResolvedValue(null);

    const response = await request(VALID_ID);

    expect(response.status).toBe(401);
    expect(findOwnedContent).not.toHaveBeenCalled();
  });

  it("serves original bytes for an owned saved archive with restrictive browser headers", async () => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedContent.mockResolvedValue({
      archive: { id: VALID_ID, status: "saved", snapshot: {} },
      content: { kind: "original", bytes: Buffer.from("<h1>preserved original</h1>") },
    });

    const response = await request(VALID_ID, "sid=session-1");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<h1>preserved original</h1>");
    expect(response.headers.get("content-type")).toMatch(/^text\/html(?:;|$)/i);
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toMatch(/(?:no-store|private)/i);
    const csp = response.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("img-src 'self'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toMatch(/(?:^|;)\s*sandbox allow-same-origin(?:;|$)/);
    expect(findOwnedContent).toHaveBeenCalledWith("owner-1", VALID_ID, "original");
  });

  it("returns 404 when authenticated user does not own the archive", async () => {
    verifySession.mockResolvedValue({ userId: "other-user", membership: { status: "active" } });
    findOwnedContent.mockResolvedValue(null);

    const response = await request(VALID_ID, "sid=session-2");

    expect(response.status).toBe(404);
    expect(findOwnedContent).toHaveBeenCalledWith("other-user", VALID_ID, "original");
  });

  it("allows an authenticated admin to view an archive's original HTML", async () => {
    verifySession.mockResolvedValue(null);
    verifyAdminToken.mockReturnValue(true);
    findById.mockReturnValue({ id: VALID_ID, ownerId: "owner-1", status: "saved" });
    findOwnedContent.mockResolvedValue({
      archive: { id: VALID_ID, status: "saved", snapshot: {} },
      content: { kind: "original", bytes: Buffer.from("<h1>admin view</h1>") },
    });

    const response = await request(VALID_ID, "archive_admin=valid");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<h1>admin view</h1>");
    expect(findOwnedContent).toHaveBeenCalledWith("owner-1", VALID_ID, "original");
  });

  it.each([
    ["missing", null],
    ["failed", null],
    ["pending", null],
  ])("does not expose content for a %s archive", async (_state, result) => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedContent.mockResolvedValue(result);
    const response = await request(VALID_ID, "sid=session-1");
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("preserved original");
  });

  it.each([
    "not-a-uuid",
    "../snapshot.json",
    `${VALID_ID}/../../snapshot.json`,
    "%2e%2e%2foriginal.html",
  ])("rejects invalid and traversal-like IDs before storage lookup: %s", async (id) => {
    const response = await request(id);
    expect(response.status).toBe(404);
    expect(findOwnedContent).not.toHaveBeenCalled();
  });
});
