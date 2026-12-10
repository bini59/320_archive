import { beforeEach, describe, expect, it, vi } from "vitest";

const findOwnedById = vi.fn();
const findPublicById = vi.fn();
const setVisibility = vi.fn();
const verifySession = vi.fn();
const cookieGet = vi.fn();
const revalidateTag = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ get: cookieGet }),
}));
vi.mock("next/cache", () => ({ revalidateTag }));
vi.mock("@/lib/auth", () => ({
  AuthConfigurationError: class AuthConfigurationError extends Error {},
  AuthUnavailableError: class AuthUnavailableError extends Error {},
  verifySession,
}));
vi.mock("@/lib/archive/service", () => ({
  getArchiveService: () => ({ findOwnedById, findPublicById, setVisibility }),
}));

const VALID_ID = "123e4567-e89b-42d3-a456-426614174000";

describe("/api/archives/[id]", () => {
  beforeEach(() => {
    findOwnedById.mockReset();
    findPublicById.mockReset();
    setVisibility.mockReset();
    verifySession.mockReset();
    cookieGet.mockReset();
    revalidateTag.mockReset();
  });

  it("rejects non-UUID archive IDs with 404", async () => {
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/archives/bad-id"), {
      params: Promise.resolve({ id: "bad-id" }),
    });
    expect(response.status).toBe(404);
  });

  it("updates visibility and revalidates public-archives tag", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });
    setVisibility.mockReturnValue(true);

    const { PATCH } = await import("./route");
    const response = await PATCH(
      new Request(`http://localhost/api/archives/${VALID_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ visibility: "public" }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );

    expect(response.status).toBe(200);
    expect(setVisibility).toHaveBeenCalledWith("u1", VALID_ID, "public");
    expect(revalidateTag).toHaveBeenCalledWith("public-archives", "max");
    expect(await response.json()).toEqual({ id: VALID_ID, visibility: "public" });
  });

  it("rejects invalid visibility payload with 400", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });

    const { PATCH } = await import("./route");
    const response = await PATCH(
      new Request(`http://localhost/api/archives/${VALID_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ visibility: "unlisted" }),
      }),
      { params: Promise.resolve({ id: VALID_ID }) },
    );

    expect(response.status).toBe(400);
    expect(setVisibility).not.toHaveBeenCalled();
  });
});
