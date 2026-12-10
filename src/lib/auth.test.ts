import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const headerMocks = vi.hoisted(() => ({
  cookies: vi.fn(),
  headers: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: headerMocks.cookies, headers: headerMocks.headers }));
vi.mock("next/navigation", () => ({ redirect: headerMocks.redirect }));

const { AuthConfigurationError, AuthUnavailableError, accountCenterUrl, requireAuthenticatedSession, revokeSession, syncDeletions } =
  await import("./auth");

describe("accountCenterUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("points at the auth account centre without requiring client credentials", () => {
    vi.stubEnv("AUTH_ORIGIN", "https://auth.example.test");
    expect(accountCenterUrl()).toBe("https://auth.example.test/client");
  });

  it("tolerates a trailing slash on the configured origin", () => {
    vi.stubEnv("AUTH_ORIGIN", "https://auth.example.test/");
    expect(accountCenterUrl()).toBe("https://auth.example.test/client");
  });

  it("rejects a missing origin outside the E2E bypass", () => {
    vi.stubEnv("AUTH_ORIGIN", "");
    vi.stubEnv("ARCHIVE_E2E", "");
    expect(() => accountCenterUrl()).toThrow(AuthConfigurationError);
  });
});

describe("revokeSession", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("AUTH_ORIGIN", "https://auth.example.test");
    vi.stubEnv("CLIENT_ID", "archive");
    vi.stubEnv("APP_SECRET", "test-secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("revokes the shared session with a matched double-submit csrf pair", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302 }));

    await expect(revokeSession("session-value")).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0];
    expect(new URL(url).origin).toBe("https://auth.example.test");
    expect(new URL(url).pathname).toBe("/logout");
    expect(new URL(url).searchParams.get("client_id")).toBe("archive");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");

    const headers = init.headers as Record<string, string>;
    const csrfCookie = /csrf=([^;]+)/.exec(headers.cookie)?.[1];
    expect(headers.cookie).toContain("sid=session-value");
    expect(csrfCookie).toBeTruthy();
    expect(headers["x-csrf-token"]).toBe(csrfCookie);
  });

  it("never forwards the app secret to the browser-facing logout route", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302 }));
    await revokeSession("session-value");
    expect(JSON.stringify(fetchMock.mock.calls[0][1])).not.toContain("test-secret");
  });

  it("reports auth rejections as unavailability instead of leaking the status body", async () => {
    fetchMock.mockResolvedValue(new Response("csrf token mismatch", { status: 403 }));
    await expect(revokeSession("session-value")).rejects.toThrow(AuthUnavailableError);
  });

  it("reports a transport failure as unavailability", async () => {
    fetchMock.mockRejectedValue(new Error("socket hang up"));
    await expect(revokeSession("session-value")).rejects.toThrow(AuthUnavailableError);
  });
});

describe("syncDeletions", () => {
  beforeEach(() => {
    vi.stubEnv("AUTH_ORIGIN", "https://auth.example.test");
    vi.stubEnv("CLIENT_ID", "archive");
    vi.stubEnv("APP_SECRET", "app-secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("removes each queued user before acking it", async () => {
    const order: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: URL, init?: RequestInit) => {
      order.push(`${init?.method ?? "GET"} ${url} ${JSON.stringify(init?.headers)}`);
      return new Response(JSON.stringify(String(url).includes("/ack") ? { ok: true } : { deletions: [{ userId: "u-1" }] }));
    }));

    await expect(syncDeletions(async (id) => { order.push(`remove ${id}`); })).resolves.toBe(1);
    expect(order).toEqual([
      'GET https://auth.example.test/deletions?client_id=archive {"x-app-secret":"app-secret"}',
      "remove u-1",
      'POST https://auth.example.test/deletions/u-1/ack?client_id=archive {"x-app-secret":"app-secret"}',
    ]);
  });

  it("does not ack when removal fails", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ deletions: [{ userId: "u-2" }] })));
    vi.stubGlobal("fetch", fetchMock);
    await expect(syncDeletions(async () => { throw new Error("disk"); })).rejects.toThrow("disk");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("requireAuthenticatedSession", () => {
  beforeEach(() => {
    headerMocks.cookies.mockReset();
    headerMocks.headers.mockReset();
    headerMocks.redirect.mockReset();
    vi.stubEnv("AUTH_ORIGIN", "https://auth.example.test");
    vi.stubEnv("CLIENT_ID", "archive");
    vi.stubEnv("APP_SECRET", "app-secret");
    vi.stubEnv("APP_ORIGIN", "https://archive.example.test");
    vi.stubEnv("ARCHIVE_E2E", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("preserves return_to path when redirecting unauthenticated users", async () => {
    headerMocks.cookies.mockResolvedValue({ get: () => undefined });
    headerMocks.redirect.mockImplementation((target: string) => {
      throw new Error(`REDIRECT:${target}`);
    });

    await expect(requireAuthenticatedSession("/api/billing/checkout?interval=year")).rejects.toThrow(
      "REDIRECT:https://auth.example.test/login?client_id=archive&return_to=https%3A%2F%2Farchive.example.test%2Fapi%2Fbilling%2Fcheckout%3Finterval%3Dyear",
    );
  });

  it("falls back to /app return_to for protocol-relative paths", async () => {
    headerMocks.cookies.mockResolvedValue({ get: () => undefined });
    headerMocks.redirect.mockImplementation((target: string) => {
      throw new Error(`REDIRECT:${target}`);
    });

    await expect(requireAuthenticatedSession("//evil.example/steal")).rejects.toThrow(
      "REDIRECT:https://auth.example.test/login?client_id=archive&return_to=https%3A%2F%2Farchive.example.test%2Fapp",
    );
  });
});
