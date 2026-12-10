import { describe, expect, it } from "vitest";
import { normalizePublicArchiveQuery, queryKeys } from "./keys";

describe("queryKeys", () => {
  it("builds hierarchical folder keys for targeted and broad invalidation", () => {
    expect(queryKeys.folders.all).toEqual(["folders"]);
    expect(queryKeys.folders.list()).toEqual(["folders", "list"]);
    expect(queryKeys.folders.detail("f-1")).toEqual(["folders", "detail", "f-1"]);
    expect(queryKeys.folders.archives("f-1")).toEqual(["folders", "detail", "f-1", "archives"]);
  });

  it("normalizes public archive query keys deterministically", () => {
    expect(normalizePublicArchiveQuery()).toEqual({ q: "", tag: "", page: 1 });
    expect(normalizePublicArchiveQuery({ q: "  hello  ", tag: " Dev ", page: 2 })).toEqual({
      q: "hello",
      tag: "dev",
      page: 2,
    });
    expect(normalizePublicArchiveQuery({ page: 0 })).toEqual({ q: "", tag: "", page: 1 });
    expect(normalizePublicArchiveQuery({ page: -3 })).toEqual({ q: "", tag: "", page: 1 });
  });

  it("produces identical keys for equivalent archive queries", () => {
    expect(queryKeys.archives.list({ q: "  rust ", tag: "Tech", page: 1 })).toEqual(
      queryKeys.archives.list({ q: "rust", tag: "tech" }),
    );
    expect(queryKeys.archives.detail("abc")).toEqual(["archives", "detail", "abc"]);
  });
});
