import { beforeEach, describe, expect, it, vi } from "vitest";

const listFolders = vi.fn();
const createFolder = vi.fn();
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
  getArchiveService: () => ({ listFolders, createFolder }),
}));

describe("/api/folders", () => {
  beforeEach(() => {
    listFolders.mockReset();
    createFolder.mockReset();
    verifySession.mockReset();
    cookieGet.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    verifySession.mockResolvedValue(null);
    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(401);
    expect(listFolders).not.toHaveBeenCalled();
  });

  it("lists folders for an active user", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });
    listFolders.mockReturnValue([{ id: "f1", ownerId: "u1", name: "Docs", createdAt: "2026-01-01", updatedAt: "2026-01-01" }]);

    const { GET } = await import("./route");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      folders: [{ id: "f1", ownerId: "u1", name: "Docs", createdAt: "2026-01-01", updatedAt: "2026-01-01" }],
    });
  });

  it("creates a folder and returns 201", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });
    createFolder.mockReturnValue({ id: "f2", ownerId: "u1", name: "Reading", createdAt: "2026-01-01", updatedAt: "2026-01-01" });

    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/folders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "  Reading  " }),
      }),
    );

    expect(response.status).toBe(201);
    expect(createFolder).toHaveBeenCalledWith("u1", "Reading");
  });

  it("returns 400 on blank folder name and 409 on duplicate", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });

    const { POST } = await import("./route");
    const blankRes = await POST(
      new Request("http://localhost/api/folders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "   " }),
      }),
    );
    expect(blankRes.status).toBe(400);

    createFolder.mockImplementation(() => {
      throw new Error("UNIQUE constraint failed: folders.name");
    });
    const dupRes = await POST(
      new Request("http://localhost/api/folders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Docs" }),
      }),
    );
    expect(dupRes.status).toBe(409);
  });
});
