import { beforeEach, describe, expect, it, vi } from "vitest";

const listFolders = vi.fn();
const listOwned = vi.fn();
const renameFolder = vi.fn();
const deleteFolder = vi.fn();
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
  getArchiveService: () => ({ listFolders, listOwned, renameFolder, deleteFolder }),
}));

describe("/api/folders/[folderId]", () => {
  beforeEach(() => {
    listFolders.mockReset();
    listOwned.mockReset();
    renameFolder.mockReset();
    deleteFolder.mockReset();
    verifySession.mockReset();
    cookieGet.mockReset();
  });

  it("GET returns 401 when unauthenticated, 404 when folder missing, and 200 with folder and archives", async () => {
    const { GET } = await import("./route");

    verifySession.mockResolvedValueOnce(null);
    const unauth = await GET(new Request("http://localhost/api/folders/f1"), { params: Promise.resolve({ folderId: "f1" }) });
    expect(unauth.status).toBe(401);

    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });

    listFolders.mockReturnValueOnce([]);
    const notFound = await GET(new Request("http://localhost/api/folders/missing"), {
      params: Promise.resolve({ folderId: "missing" }),
    });
    expect(notFound.status).toBe(404);

    const folder = { id: "f1", ownerId: "u1", name: "Docs", createdAt: "2026-01-01", updatedAt: "2026-01-01" };
    const archives = [{ id: "a1", originalUrl: "https://example.com" }];
    listFolders.mockReturnValueOnce([folder]);
    listOwned.mockReturnValueOnce(archives);

    const ok = await GET(new Request("http://localhost/api/folders/f1"), { params: Promise.resolve({ folderId: "f1" }) });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ folder, archives });
    expect(listOwned).toHaveBeenCalledWith("u1", "f1");
  });

  it("PATCH validates input, handles 404/409, and renames folder on 200", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });

    const { PATCH } = await import("./route");

    const invalidJson = await PATCH(new Request("http://localhost/api/folders/f1", { method: "PATCH", body: "{" }), {
      params: Promise.resolve({ folderId: "f1" }),
    });
    expect(invalidJson.status).toBe(400);

    const blankName = await PATCH(
      new Request("http://localhost/api/folders/f1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "   " }),
      }),
      { params: Promise.resolve({ folderId: "f1" }) },
    );
    expect(blankName.status).toBe(400);

    renameFolder.mockReturnValueOnce(null);
    const notFound = await PATCH(
      new Request("http://localhost/api/folders/f1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Renamed" }),
      }),
      { params: Promise.resolve({ folderId: "f1" }) },
    );
    expect(notFound.status).toBe(404);

    renameFolder.mockImplementationOnce(() => {
      throw new Error("UNIQUE constraint failed: folders.name");
    });
    const conflict = await PATCH(
      new Request("http://localhost/api/folders/f1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Existing" }),
      }),
      { params: Promise.resolve({ folderId: "f1" }) },
    );
    expect(conflict.status).toBe(409);

    const updated = { id: "f1", ownerId: "u1", name: "Renamed", createdAt: "2026-01-01", updatedAt: "2026-01-02" };
    renameFolder.mockReturnValueOnce(updated);
    const ok = await PATCH(
      new Request("http://localhost/api/folders/f1", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "  Renamed  " }),
      }),
      { params: Promise.resolve({ folderId: "f1" }) },
    );
    expect(ok.status).toBe(200);
    expect(renameFolder).toHaveBeenLastCalledWith("u1", "f1", "Renamed");
    expect(await ok.json()).toEqual({ folder: updated });
  });

  it("DELETE returns 404 when missing and 200 when deleted", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });

    const { DELETE } = await import("./route");

    deleteFolder.mockReturnValueOnce(false);
    const notFound = await DELETE(new Request("http://localhost/api/folders/f1", { method: "DELETE" }), {
      params: Promise.resolve({ folderId: "f1" }),
    });
    expect(notFound.status).toBe(404);

    deleteFolder.mockReturnValueOnce(true);
    const ok = await DELETE(new Request("http://localhost/api/folders/f1", { method: "DELETE" }), {
      params: Promise.resolve({ folderId: "f1" }),
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ deleted: true, id: "f1" });
  });
});
