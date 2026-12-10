import { beforeEach, describe, expect, it, vi } from "vitest";
import { TagValidationError } from "@/lib/archive/tags";
import { ArchiveUrlError } from "@/lib/archive/url";

const listPublic = vi.fn();
const listFolders = vi.fn();
const create = vi.fn();
const verifySession = vi.fn();
const cookieGet = vi.fn();
const revalidateTag = vi.fn();

vi.mock("next/cache", () => ({
  revalidateTag,
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
}));
vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ get: cookieGet }),
}));
vi.mock("@/lib/auth", () => ({
  AuthConfigurationError: class AuthConfigurationError extends Error {},
  AuthUnavailableError: class AuthUnavailableError extends Error {},
  verifySession,
}));
vi.mock("@/lib/archive/service", () => ({
  getArchiveService: () => ({ listPublic, listFolders, create }),
}));

describe("/api/archives", () => {
  beforeEach(() => {
    listPublic.mockReset();
    listFolders.mockReset();
    create.mockReset();
    verifySession.mockReset();
    cookieGet.mockReset();
    revalidateTag.mockReset();
  });

  it("GET lists public archives with parsed query params", async () => {
    const payload = { items: [], total: 0, page: 2, pageSize: 20, pageCount: 1 };
    listPublic.mockReturnValue(payload);

    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost/api/archives?q=react&tag=dev&page=2"));

    expect(response.status).toBe(200);
    expect(listPublic).toHaveBeenCalledWith({ q: "react", tag: "dev", page: 2 });
    expect(await response.json()).toEqual(payload);
  });

  it("POST returns 401 when unauthenticated", async () => {
    verifySession.mockResolvedValue(null);
    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com", folderId: "f1" }),
      }),
    );

    expect(response.status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });

  it("POST validates JSON, folderId, ownership, url, and tags", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });
    listFolders.mockReturnValue([{ id: "f1", ownerId: "u1", name: "Docs", createdAt: "2026-01-01", updatedAt: "2026-01-01" }]);

    const { POST } = await import("./route");

    const invalidJson = await POST(new Request("http://localhost/api/archives", { method: "POST", body: "not-json" }));
    expect(invalidJson.status).toBe(400);

    const missingFolder = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com" }),
      }),
    );
    expect(missingFolder.status).toBe(400);

    const unknownFolder = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com", folderId: "other" }),
      }),
    );
    expect(unknownFolder.status).toBe(404);

    const blankUrl = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "   ", folderId: "f1" }),
      }),
    );
    expect(blankUrl.status).toBe(400);

    const badTags = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com", folderId: "f1", tags: 123 }),
      }),
    );
    expect(badTags.status).toBe(400);
  });

  it("POST creates a public archive, returns 201, and revalidates public-archives tag", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });
    listFolders.mockReturnValue([{ id: "f1", ownerId: "u1", name: "Docs", createdAt: "2026-01-01", updatedAt: "2026-01-01" }]);
    const archive = { id: "a1", originalUrl: "https://example.com", visibility: "public", status: "ready", failureCode: null };
    create.mockResolvedValue({ archive, created: true });

    const { POST } = await import("./route");
    const response = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: " https://example.com ", folderId: "f1", tags: "dev", visibility: "public" }),
      }),
    );

    expect(response.status).toBe(201);
    expect(create).toHaveBeenCalledWith("https://example.com", "dev", "u1", "f1", "public");
    expect(revalidateTag).toHaveBeenCalledWith("public-archives", "max");
    expect(await response.json()).toEqual({ archive, created: true });
  });

  it("POST returns 422 on capture failure and 400 on ArchiveUrlError / TagValidationError", async () => {
    cookieGet.mockReturnValue({ value: "sid-1" });
    verifySession.mockResolvedValue({ userId: "u1", membership: { status: "active" } });
    listFolders.mockReturnValue([{ id: "f1", ownerId: "u1", name: "Docs", createdAt: "2026-01-01", updatedAt: "2026-01-01" }]);

    const { POST } = await import("./route");

    create.mockResolvedValueOnce({
      archive: { id: "a2", status: "failed", failureCode: "timeout" },
      created: true,
    });
    const failedRes = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com", folderId: "f1" }),
      }),
    );
    expect(failedRes.status).toBe(422);
    const failedBody = (await failedRes.json()) as { code: string; retryable: boolean };
    expect(failedBody.code).toBe("timeout");
    expect(failedBody.retryable).toBe(true);

    create.mockRejectedValueOnce(new ArchiveUrlError("잘못된 URL"));
    const urlErrRes = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "ftp://example.com", folderId: "f1" }),
      }),
    );
    expect(urlErrRes.status).toBe(400);

    create.mockRejectedValueOnce(new TagValidationError("태그가 너무 많습니다"));
    const tagErrRes = await POST(
      new Request("http://localhost/api/archives", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: "https://example.com", folderId: "f1", tags: "a,b,c" }),
      }),
    );
    expect(tagErrRes.status).toBe(400);
  });
});
