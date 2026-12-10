import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockAuthUnavailableError extends Error {}
  class MockAuthConfigurationError extends Error {}
  return {
    cookieGet: vi.fn(),
    verifySession: vi.fn(),
    currentAppOrigin: vi.fn(),
    loginUrl: vi.fn(),
    redirect: vi.fn(),
    notFound: vi.fn(),
    MockAuthUnavailableError,
    MockAuthConfigurationError,
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.cookieGet }),
}));
vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}));
vi.mock("@/lib/auth", () => ({
  AuthUnavailableError: mocks.MockAuthUnavailableError,
  AuthConfigurationError: mocks.MockAuthConfigurationError,
  verifySession: mocks.verifySession,
  currentAppOrigin: mocks.currentAppOrigin,
  loginUrl: mocks.loginUrl,
}));

import {
  AdminAuthorizationError,
  isAdminIdentity,
  isArchiveAdmin,
  requireAdmin,
  requireAdminPage,
  requireArchiveAdmin,
} from "./admin";

const adminIdentity = {
  userId: "admin-1",
  email: "admin@example.com",
  name: "Admin",
  avatarUrl: null,
  membership: { role: "admin", status: "active" },
};

const memberIdentity = {
  userId: "member-1",
  email: "member@example.com",
  name: "Member",
  avatarUrl: null,
  membership: { role: "member", status: "active" },
};

const inactiveAdminIdentity = {
  userId: "admin-2",
  email: "inactive@example.com",
  name: "Inactive Admin",
  avatarUrl: null,
  membership: { role: "admin", status: "disabled" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.currentAppOrigin.mockResolvedValue("https://archive.bini59.dev");
  mocks.loginUrl.mockImplementation((returnTo: string) => new URL(`https://auth.bini59.dev/login?return_to=${encodeURIComponent(returnTo)}`));
  mocks.redirect.mockImplementation((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  });
  mocks.notFound.mockImplementation(() => {
    throw new Error("NOT_FOUND");
  });
});

describe("SSO admin authorization boundary", () => {
  it("recognizes only active admin memberships", () => {
    expect(isAdminIdentity(adminIdentity)).toBe(true);
    expect(isAdminIdentity(memberIdentity)).toBe(false);
    expect(isAdminIdentity(inactiveAdminIdentity)).toBe(false);
    expect(isAdminIdentity(null)).toBe(false);
  });

  it("evaluates isArchiveAdmin and requireArchiveAdmin from sid session", async () => {
    mocks.cookieGet.mockReturnValue({ value: "sid-admin" });
    mocks.verifySession.mockResolvedValueOnce(adminIdentity);
    expect(await isArchiveAdmin()).toBe(true);

    mocks.verifySession.mockResolvedValueOnce(memberIdentity);
    expect(await isArchiveAdmin()).toBe(false);

    mocks.verifySession.mockResolvedValueOnce(inactiveAdminIdentity);
    await expect(requireArchiveAdmin()).rejects.toBeInstanceOf(AdminAuthorizationError);

    mocks.verifySession.mockRejectedValueOnce(new mocks.MockAuthUnavailableError("down"));
    expect(await isArchiveAdmin()).toBe(false);
  });

  it("guards admin pages with SSO login redirect and notFound for non-admins", async () => {
    mocks.cookieGet.mockReturnValue(undefined);
    mocks.verifySession.mockResolvedValueOnce(null);
    await expect(requireAdminPage("/admin")).rejects.toThrow("REDIRECT:https://auth.bini59.dev/login");
    expect(mocks.loginUrl).toHaveBeenCalledWith("https://archive.bini59.dev/admin");

    mocks.cookieGet.mockReturnValue({ value: "sid-member" });
    mocks.verifySession.mockResolvedValueOnce(memberIdentity);
    await expect(requireAdminPage("/admin")).rejects.toThrow("NOT_FOUND");

    mocks.verifySession.mockResolvedValueOnce(inactiveAdminIdentity);
    await expect(requireAdminPage("/admin")).rejects.toThrow("NOT_FOUND");

    mocks.cookieGet.mockReturnValue({ value: "sid-admin" });
    mocks.verifySession.mockResolvedValueOnce(adminIdentity);
    await expect(requireAdminPage("/admin")).resolves.toEqual(adminIdentity);
  });

  it("guards admin API routes with 401, 403, and 503 responses", async () => {
    mocks.cookieGet.mockReturnValue(undefined);
    mocks.verifySession.mockResolvedValueOnce(null);
    const unauth = await requireAdmin();
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.response.status).toBe(401);
      expect(unauth.response.headers.get("cache-control")).toBe("no-store");
    }

    mocks.cookieGet.mockReturnValue({ value: "sid-member" });
    mocks.verifySession.mockResolvedValueOnce(memberIdentity);
    const forbidden = await requireAdmin();
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) {
      expect(forbidden.response.status).toBe(403);
      expect(forbidden.response.headers.get("cache-control")).toBe("no-store");
    }

    mocks.verifySession.mockResolvedValueOnce(inactiveAdminIdentity);
    const inactive = await requireAdmin();
    expect(inactive.ok).toBe(false);
    if (!inactive.ok) {
      expect(inactive.response.status).toBe(403);
    }

    mocks.verifySession.mockRejectedValueOnce(new mocks.MockAuthUnavailableError("auth down"));
    const unavailable = await requireAdmin();
    expect(unavailable.ok).toBe(false);
    if (!unavailable.ok) {
      expect(unavailable.response.status).toBe(503);
      expect(unavailable.response.headers.get("cache-control")).toBe("no-store");
    }

    mocks.verifySession.mockRejectedValueOnce(new mocks.MockAuthConfigurationError("missing env"));
    const unconfigured = await requireAdmin();
    expect(unconfigured.ok).toBe(false);
    if (!unconfigured.ok) {
      expect(unconfigured.response.status).toBe(503);
    }

    mocks.cookieGet.mockReturnValue({ value: "sid-admin" });
    mocks.verifySession.mockResolvedValueOnce(adminIdentity);
    const ok = await requireAdmin();
    expect(ok).toEqual({ ok: true, identity: adminIdentity });
  });
});
