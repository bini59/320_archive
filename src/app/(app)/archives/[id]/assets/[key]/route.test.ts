import { beforeEach, describe, expect, it, vi } from "vitest";

import { SnapshotContentNotFoundError, type AssetKey } from "@/lib/archive/types";

const findOwnedAsset = vi.fn();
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
vi.mock("@/lib/archive/service", () => ({ getArchiveService: () => ({ findOwnedAsset, findById }) }));

const ID = "123e4567-e89b-42d3-a456-426614174000";
const PNG_KEY = `${"a".repeat(64)}.png` as AssetKey;
const PDF_KEY = `${"b".repeat(64)}.pdf` as AssetKey;
const CSS_KEY = `${"c".repeat(64)}.css` as AssetKey;

async function request(id = ID, key: string = PNG_KEY, cookie?: string) {
  const { GET } = await import("./route");
  return GET(new Request(`http://localhost/archives/${id}/assets/${key}`, { headers: cookie ? { cookie } : undefined }), { params: Promise.resolve({ id, key }) });
}

describe("GET /archives/[id]/assets/[key]", () => {
  beforeEach(() => {
    findOwnedAsset.mockReset();
    findById.mockReset();
    verifySession.mockReset();
    verifyAdminToken.mockReset().mockReturnValue(false);
  });

  it.each([["invalid", PNG_KEY], [ID, "../snapshot.json"], [ID, `${"a".repeat(64)}.html`]])("rejects invalid id/key before lookup", async (id, key) => {
    expect((await request(id, key)).status).toBe(404);
    expect(findOwnedAsset).not.toHaveBeenCalled();
  });

  it("returns 401 for assets without a session", async () => {
    verifySession.mockResolvedValue(null);

    expect((await request()).status).toBe(401);
    expect(findOwnedAsset).not.toHaveBeenCalled();
  });

  it("returns 404 when authenticated user does not own the archive", async () => {
    verifySession.mockResolvedValue({ userId: "other-user", membership: { status: "active" } });
    findOwnedAsset.mockResolvedValue(null);

    expect((await request(ID, PNG_KEY, "sid=session-2")).status).toBe(404);
    expect(findOwnedAsset).toHaveBeenCalledWith("other-user", ID, PNG_KEY);
  });

  it("does not serve unsaved, missing, or non-member assets", async () => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedAsset.mockResolvedValueOnce(null).mockRejectedValueOnce(new SnapshotContentNotFoundError(ID, "original"));
    expect((await request(ID, PNG_KEY, "sid=session-1")).status).toBe(404);
    expect((await request(ID, PNG_KEY, "sid=session-1")).status).toBe(404);
  });

  it("serves an image inline with stored metadata for the owner", async () => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedAsset.mockResolvedValue({ archive: { status: "saved" }, stored: { asset: { key: PNG_KEY, mimeType: "image/png", byteLength: 3 }, bytes: Buffer.from([1, 2, 3]) } });
    const response = await request(ID, PNG_KEY, "sid=session-1");
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-length")).toBe("3");
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("forces attachments to a server-selected ASCII filename", async () => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedAsset.mockResolvedValue({ archive: { status: "saved" }, stored: { asset: { key: PDF_KEY, mimeType: "application/pdf", byteLength: 2 }, bytes: Buffer.from("ok") } });
    const response = await request(ID, PDF_KEY, "sid=session-1");
    expect(response.headers.get("content-disposition")).toBe('attachment; filename="archived-asset.pdf"');
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(findOwnedAsset).toHaveBeenCalledWith("owner-1", ID, PDF_KEY);
  });

  it("serves self-hosted CSS inline for the rendered viewer", async () => {
    verifySession.mockResolvedValue({ userId: "owner-1", membership: { status: "active" } });
    findOwnedAsset.mockResolvedValue({ archive: { status: "saved" }, stored: { asset: { key: CSS_KEY, mimeType: "text/css", byteLength: 15 }, bytes: Buffer.from("body{color:red}") } });
    const response = await request(ID, CSS_KEY, "sid=session-1");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/css");
    expect(response.headers.get("content-disposition")).toBe("inline");
    expect(await response.text()).toBe("body{color:red}");
  });
});
