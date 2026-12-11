import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { LOCALE_HEADER } from "@/i18n/config";

const mocks = vi.hoisted(() => ({
  isE2eAuthBypass: vi.fn(),
  verifySession: vi.fn(),
  loginUrl: vi.fn((returnTo: string) => new URL(`https://auth.example.test/login?return_to=${encodeURIComponent(returnTo)}`)),
}));

vi.mock("@/lib/auth", () => ({
  AuthConfigurationError: class AuthConfigurationError extends Error {},
  AuthUnavailableError: class AuthUnavailableError extends Error {},
  isE2eAuthBypass: mocks.isE2eAuthBypass,
  verifySession: mocks.verifySession,
  loginUrl: mocks.loginUrl,
}));

const { AuthConfigurationError, AuthUnavailableError } = await import("@/lib/auth");
const { config, proxy } = await import("./proxy");

describe("proxy", () => {
  beforeEach(() => {
    mocks.isE2eAuthBypass.mockReset().mockReturnValue(false);
    mocks.verifySession.mockReset();
    mocks.loginUrl.mockClear();
    vi.stubEnv("APP_ORIGIN", "https://archive.example.test");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("only matches /app routes and locale landing routes in matcher config", () => {
    expect(config.matcher).toContain("/app");
    expect(config.matcher).toContain("/app/:path*");
    expect(config.matcher).toContain("/en");
    expect(config.matcher).toContain("/ko");
    expect(config.matcher).toContain("/ja");
    expect(config.matcher).toContain("/zh");
    expect(config.matcher).not.toContain("/");
    expect(config.matcher).not.toContain("/archives/:path*");
  });

  it("forwards route locale header on landing locale paths without checking auth", async () => {
    const request = new NextRequest("https://archive.example.test/ko");
    const response = await proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get(`x-middleware-request-${LOCALE_HEADER}`)).toBe("ko");
    expect(mocks.verifySession).not.toHaveBeenCalled();
  });

  it("skips proxy auth on non-/app routes where handlers enforce their own auth", async () => {
    const rootResponse = await proxy(new NextRequest("https://archive.example.test/"));
    const archiveDetailResponse = await proxy(new NextRequest("https://archive.example.test/archives/11111111-1111-4111-8111-111111111111"));

    expect(rootResponse.status).toBe(200);
    expect(archiveDetailResponse.status).toBe(200);
    expect(mocks.verifySession).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated /app requests to login and clears stale sid cookie", async () => {
    mocks.verifySession.mockResolvedValue(null);
    const request = new NextRequest("https://archive.example.test/app?folderId=f1", {
      headers: { cookie: "sid=stale-session" },
    });

    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(mocks.loginUrl).toHaveBeenCalledWith("https://archive.example.test/app?folderId=f1");
    expect(response.headers.get("location")).toContain("return_to=https%3A%2F%2Farchive.example.test%2Fapp%3FfolderId%3Df1");
    expect(response.cookies.get("sid")?.value).toBe("");
  });

  it("allows authenticated active members to access /app", async () => {
    mocks.verifySession.mockResolvedValue({
      userId: "u1",
      email: "user@example.test",
      name: "User",
      avatarUrl: null,
      membership: { role: "member", status: "active" },
    });

    const response = await proxy(new NextRequest("https://archive.example.test/app", {
      headers: { cookie: "sid=valid-session" },
    }));

    expect(response.status).toBe(200);
    expect(mocks.verifySession).toHaveBeenCalledWith("valid-session");
  });

  it("returns 503 when auth is unconfigured or unavailable on /app", async () => {
    mocks.verifySession.mockRejectedValueOnce(new AuthConfigurationError("missing"));
    const unconfigured = await proxy(new NextRequest("https://archive.example.test/app"));
    expect(unconfigured.status).toBe(503);

    mocks.verifySession.mockRejectedValueOnce(new AuthUnavailableError("down"));
    const unavailable = await proxy(new NextRequest("https://archive.example.test/app"));
    expect(unavailable.status).toBe(503);
  });
});
