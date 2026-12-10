import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  findLatestSemVerTag,
  parseSemVerTag,
  resolveReleaseVersion,
} from "./resolve-release-version.mjs";

const scriptPath = path.resolve(
  process.cwd(),
  "scripts/resolve-release-version.mjs",
);

describe("parseSemVerTag", () => {
  it("parses strict vX.Y.Z tags", () => {
    expect(parseSemVerTag("v0.1.0")).toEqual({
      major: 0,
      minor: 1,
      patch: 0,
      tag: "v0.1.0",
    });
    expect(parseSemVerTag("v12.34.56")).toEqual({
      major: 12,
      minor: 34,
      patch: 56,
      tag: "v12.34.56",
    });
  });

  it("ignores non-semver or prerelease tags", () => {
    expect(parseSemVerTag("1.0.0")).toBeNull();
    expect(parseSemVerTag("v1.0")).toBeNull();
    expect(parseSemVerTag("v01.2.3")).toBeNull();
    expect(parseSemVerTag("v1.0.0-rc.1")).toBeNull();
    expect(parseSemVerTag("release-2026")).toBeNull();
  });
});

describe("findLatestSemVerTag", () => {
  it("sorts SemVer tags numerically instead of lexicographically", () => {
    const latest = findLatestSemVerTag([
      "v0.1.0",
      "v0.9.5",
      "v0.10.0",
      "v0.2.99",
      "v1.0.0-beta.1",
      "not-a-tag",
    ]);

    expect(latest?.tag).toBe("v0.10.0");
  });

  it("returns null when no SemVer tags exist", () => {
    expect(findLatestSemVerTag([])).toBeNull();
    expect(findLatestSemVerTag(["deploy-1", "v1.0.0-rc.1"])).toBeNull();
  });
});

describe("resolveReleaseVersion", () => {
  it("starts at v0.1.0 when no tags exist and bump is patch or omitted", () => {
    expect(resolveReleaseVersion({ existingTags: [] })).toEqual({
      tag: "v0.1.0",
      previousTag: null,
    });
    expect(
      resolveReleaseVersion({ existingTags: [], bump: "patch" }),
    ).toEqual({
      tag: "v0.1.0",
      previousTag: null,
    });
  });

  it("handles initial minor and major bumps when no tags exist", () => {
    expect(
      resolveReleaseVersion({ existingTags: [], bump: "minor" }),
    ).toEqual({
      tag: "v0.1.0",
      previousTag: null,
    });
    expect(
      resolveReleaseVersion({ existingTags: [], bump: "major" }),
    ).toEqual({
      tag: "v1.0.0",
      previousTag: null,
    });
  });

  it("increments patch, minor, and major from the highest existing SemVer tag", () => {
    const existingTags = ["v0.1.0", "v0.9.4", "v0.10.2"];

    expect(
      resolveReleaseVersion({ existingTags, bump: "patch" }),
    ).toEqual({
      tag: "v0.10.3",
      previousTag: "v0.10.2",
    });

    expect(
      resolveReleaseVersion({ existingTags, bump: "minor" }),
    ).toEqual({
      tag: "v0.11.0",
      previousTag: "v0.10.2",
    });

    expect(
      resolveReleaseVersion({ existingTags, bump: "major" }),
    ).toEqual({
      tag: "v1.0.0",
      previousTag: "v0.10.2",
    });
  });

  it("accepts explicit version with or without leading v and overrides bump", () => {
    expect(
      resolveReleaseVersion({
        existingTags: ["v0.1.0"],
        bump: "major",
        explicitVersion: "0.2.5",
      }),
    ).toEqual({
      tag: "v0.2.5",
      previousTag: "v0.1.0",
    });

    expect(
      resolveReleaseVersion({
        existingTags: ["v0.1.0"],
        bump: "patch",
        explicitVersion: "  v2.0.0  ",
      }),
    ).toEqual({
      tag: "v2.0.0",
      previousTag: "v0.1.0",
    });
  });

  it("rejects duplicate explicit versions", () => {
    expect(() =>
      resolveReleaseVersion({
        existingTags: ["v0.1.0", "v0.2.0"],
        explicitVersion: "0.2.0",
      }),
    ).toThrow(/already exists/i);
  });

  it("rejects invalid explicit versions and bump types", () => {
    expect(() =>
      resolveReleaseVersion({
        existingTags: [],
        explicitVersion: "v1.2",
      }),
    ).toThrow(/invalid explicit version/i);

    expect(() =>
      resolveReleaseVersion({
        existingTags: [],
        explicitVersion: "v01.2.3",
      }),
    ).toThrow(/invalid explicit version/i);

    expect(() =>
      resolveReleaseVersion({
        existingTags: [],
        bump: "prepatch",
      }),
    ).toThrow(/invalid bump type/i);
  });
});

describe("resolve-release-version CLI", () => {
  it("reads git tags from a repo and writes GITHUB_OUTPUT", () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), "archive-56-release-"));
    try {
      execFileSync("git", ["init"], { cwd: tempDir });
      execFileSync("git", ["config", "user.name", "Test"], { cwd: tempDir });
      execFileSync("git", ["config", "user.email", "test@example.com"], {
        cwd: tempDir,
      });
      execFileSync("git", ["commit", "--allow-empty", "-m", "init"], {
        cwd: tempDir,
      });

      const outputFile = path.join(tempDir, "github-output.txt");

      const firstTag = execFileSync("node", [scriptPath], {
        cwd: tempDir,
        encoding: "utf8",
        env: {
          ...process.env,
          GITHUB_OUTPUT: outputFile,
          RELEASE_BUMP: "",
          RELEASE_VERSION: "",
        },
      }).trim();
      expect(firstTag).toBe("v0.1.0");
      expect(readFileSync(outputFile, "utf8")).toContain("tag=v0.1.0\n");

      execFileSync("git", ["tag", "v0.1.0"], { cwd: tempDir });
      execFileSync("git", ["tag", "v0.9.0"], { cwd: tempDir });
      execFileSync("git", ["tag", "v0.10.0"], { cwd: tempDir });

      const nextPatch = execFileSync("node", [scriptPath], {
        cwd: tempDir,
        encoding: "utf8",
        env: { ...process.env, RELEASE_BUMP: "patch", RELEASE_VERSION: "" },
      }).trim();
      expect(nextPatch).toBe("v0.10.1");

      const nextMinor = execFileSync("node", [scriptPath], {
        cwd: tempDir,
        encoding: "utf8",
        env: { ...process.env, RELEASE_BUMP: "minor", RELEASE_VERSION: "" },
      }).trim();
      expect(nextMinor).toBe("v0.11.0");

      const explicit = execFileSync("node", [scriptPath], {
        cwd: tempDir,
        encoding: "utf8",
        env: { ...process.env, RELEASE_BUMP: "patch", RELEASE_VERSION: "1.5.0" },
      }).trim();
      expect(explicit).toBe("v1.5.0");
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
