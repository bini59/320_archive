import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SEMVER_TAG_PATTERN = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const EXPLICIT_VERSION_PATTERN = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const VALID_BUMPS = new Set(["patch", "minor", "major"]);

/**
 * @typedef {{ major: number; minor: number; patch: number; tag: string }} ParsedSemVer
 */

/**
 * @param {string} tag
 * @returns {ParsedSemVer | null}
 */
export function parseSemVerTag(tag) {
  const match = SEMVER_TAG_PATTERN.exec(tag.trim());
  if (!match) {
    return null;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    tag: `v${match[1]}.${match[2]}.${match[3]}`,
  };
}

/**
 * @param {ParsedSemVer} a
 * @param {ParsedSemVer} b
 * @returns {number}
 */
function compareSemVer(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

/**
 * @param {string[]} existingTags
 * @returns {ParsedSemVer | null}
 */
export function findLatestSemVerTag(existingTags) {
  let latest = null;
  for (const rawTag of existingTags) {
    const parsed = parseSemVerTag(rawTag);
    if (!parsed) continue;
    if (!latest || compareSemVer(parsed, latest) > 0) {
      latest = parsed;
    }
  }
  return latest;
}

/**
 * @param {{
 *   existingTags: string[];
 *   bump?: string;
 *   explicitVersion?: string;
 * }} options
 * @returns {{ tag: string; previousTag: string | null }}
 */
export function resolveReleaseVersion({
  existingTags,
  bump = "patch",
  explicitVersion = "",
}) {
  const existingSet = new Set(existingTags.map((tag) => tag.trim()).filter(Boolean));
  const latest = findLatestSemVerTag(existingTags);
  const trimmedExplicit = explicitVersion.trim();

  if (trimmedExplicit !== "") {
    const match = EXPLICIT_VERSION_PATTERN.exec(trimmedExplicit);
    if (!match) {
      throw new Error(
        `Invalid explicit version "${trimmedExplicit}". Expected SemVer format vX.Y.Z or X.Y.Z.`,
      );
    }

    const normalizedTag = `v${match[1]}.${match[2]}.${match[3]}`;
    if (existingSet.has(normalizedTag)) {
      throw new Error(`Tag "${normalizedTag}" already exists.`);
    }

    return {
      tag: normalizedTag,
      previousTag: latest ? latest.tag : null,
    };
  }

  const normalizedBump = bump.trim() || "patch";
  if (!VALID_BUMPS.has(normalizedBump)) {
    throw new Error(
      `Invalid bump type "${normalizedBump}". Expected one of: patch, minor, major.`,
    );
  }

  let nextTag;
  if (!latest) {
    nextTag = normalizedBump === "major" ? "v1.0.0" : "v0.1.0";
  } else if (normalizedBump === "major") {
    nextTag = `v${latest.major + 1}.0.0`;
  } else if (normalizedBump === "minor") {
    nextTag = `v${latest.major}.${latest.minor + 1}.0`;
  } else {
    nextTag = `v${latest.major}.${latest.minor}.${latest.patch + 1}`;
  }

  if (existingSet.has(nextTag)) {
    throw new Error(`Tag "${nextTag}" already exists.`);
  }

  return {
    tag: nextTag,
    previousTag: latest ? latest.tag : null,
  };
}

/**
 * @param {string} [cwd]
 * @returns {string[]}
 */
export function readGitTags(cwd = process.cwd()) {
  const output = execFileSync("git", ["tag", "--list"], {
    cwd,
    encoding: "utf8",
  });

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function main() {
  const existingTags = readGitTags();
  const result = resolveReleaseVersion({
    existingTags,
    bump: process.env.RELEASE_BUMP ?? "patch",
    explicitVersion: process.env.RELEASE_VERSION ?? "",
  });

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `tag=${result.tag}\nprevious_tag=${result.previousTag ?? ""}\n`,
      "utf8",
    );
  }

  process.stdout.write(`${result.tag}\n`);
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  try {
    main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n`);
    process.exit(1);
  }
}
