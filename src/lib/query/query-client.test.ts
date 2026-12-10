import { describe, expect, it } from "vitest";
import {
  ApiError,
  createQueryClient,
  DEFAULT_GC_TIME_MS,
  DEFAULT_STALE_TIME_MS,
  MAX_QUERY_RETRIES,
  shouldRetryQuery,
} from "./query-client";

describe("createQueryClient", () => {
  it("configures default staleTime, gcTime, retry, and window focus policies", () => {
    const client = createQueryClient();
    const defaults = client.getDefaultOptions();

    expect(defaults.queries?.staleTime).toBe(DEFAULT_STALE_TIME_MS);
    expect(defaults.queries?.gcTime).toBe(DEFAULT_GC_TIME_MS);
    expect(defaults.queries?.refetchOnWindowFocus).toBe(false);
    expect(defaults.queries?.retry).toBe(shouldRetryQuery);
    expect(defaults.mutations?.retry).toBe(0);
  });
});

describe("shouldRetryQuery", () => {
  it("does not retry non-transient 4xx client errors", () => {
    expect(shouldRetryQuery(0, new ApiError("Bad request", 400))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("Unauthorized", 401))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("Forbidden", 403))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("Not found", 404))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError("Conflict", 409))).toBe(false);
  });

  it("retries transient 408, 429, 5xx, and network errors up to MAX_QUERY_RETRIES", () => {
    expect(shouldRetryQuery(0, new ApiError("Timeout", 408))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError("Rate limited", 429))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError("Server error", 500))).toBe(true);
    expect(shouldRetryQuery(1, new TypeError("Failed to fetch"))).toBe(true);
    expect(shouldRetryQuery(MAX_QUERY_RETRIES, new ApiError("Server error", 503))).toBe(false);
  });
});
