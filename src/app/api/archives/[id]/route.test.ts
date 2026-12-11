import { beforeEach, describe, expect, it, vi } from "vitest";

const findOwnedById = vi.fn();
const verifySession = vi.fn();
const cookieGet = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ get: cookieGet }),
}));
vi.mock("@/lib/auth", () => ({
  AuthConfigurationError: class AuthConfigurationError extends Error {},
  AuthUnavailableError: class AuthUnavailableError extends Error {},
  verifySession,
}));
vi.mock("@/lib/archive/service", () => ({
  getArchiveService: () => ({ findOwnedById }),
}));

const VALID_ID = "123e4567-e89b-42d3-a456-426614174000";

describe("/api/archives/[id]", () => {
  beforeEach(() => {
    findOwnedById.mockReset();
    verifySession.mockReset();
    cookieGet.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    verifySession.mockResolvedValue(null);
    const { GET } = await import("./route");
    const response = await GET(new Request(`http://localhost/api/archives/${VALID_ID}`), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(response.status).toBe(401);
    expect(findOwnedById).not.toHaveBeenCalled();
  });

  it("rejects non-UUID archive IDs with 404 for authenticated users", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });

    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/archives/bad-id"), {
      params: Promise.resolve({ id: "bad-id" }),
    });
    expect(response.status).toBe(404);
    expect(findOwnedById).not.toHaveBeenCalled();
  });

  it("returns owned archive for authenticated owner and 404 for others", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });
    const archive = { id: VALID_ID, ownerId: "u1", visibility: "private", status: "saved" };
    findOwnedById.mockReturnValueOnce(archive).mockReturnValueOnce(null);

    const { GET } = await import("./route");
    const ok = await GET(new Request(`http://localhost/api/archives/${VALID_ID}`), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ archive });
    expect(findOwnedById).toHaveBeenCalledWith("u1", VALID_ID);

    const notOwned = await GET(new Request(`http://localhost/api/archives/${VALID_ID}`), {
      params: Promise.resolve({ id: VALID_ID }),
    });
    expect(notOwned.status).toBe(404);
  });
});
