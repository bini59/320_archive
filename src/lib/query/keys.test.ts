import { describe, expect, it } from "vitest";
import { queryKeys } from "./keys";

describe("queryKeys", () => {
  it("builds hierarchical folder keys for targeted and broad invalidation", () => {
    expect(queryKeys.folders.all).toEqual(["folders"]);
    expect(queryKeys.folders.list()).toEqual(["folders", "list"]);
    expect(queryKeys.folders.detail("f-1")).toEqual(["folders", "detail", "f-1"]);
    expect(queryKeys.folders.archives("f-1")).toEqual(["folders", "detail", "f-1", "archives"]);
  });

  it("builds archive detail keys", () => {
    expect(queryKeys.archives.all).toEqual(["archives"]);
    expect(queryKeys.archives.details()).toEqual(["archives", "detail"]);
    expect(queryKeys.archives.detail("abc")).toEqual(["archives", "detail", "abc"]);
  });
});
