import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { afterEach, describe, expect, it } from "vitest";

import { SqliteArchiveRepository } from "../archive/database";
import { ImmediateSemaphore } from "../archive/limiter";
import { ArchiveService } from "../archive/service";
import { LocalSnapshotStore } from "../archive/storage";
import {
  PlanLimitError,
  type AssetFetcher,
  type CaptureClient,
  type CaptureContext,
  type CapturedPage,
} from "../archive/types";
import { PLAN_LIMITS } from "./plans";

const roots: string[] = [];
const services: ArchiveService[] = [];

class TrackingCapture implements CaptureClient {
  calls = 0;
  lastContext: CaptureContext | undefined;

  constructor(private readonly page: CapturedPage) {}

  async capture(_url: string, _signal?: AbortSignal, context?: CaptureContext): Promise<CapturedPage> {
    this.calls += 1;
    this.lastContext = context;
    return this.page;
  }
}

async function createFixture(options: {
  browserCapture?: TrackingCapture;
  httpCapture?: TrackingCapture;
  assetFetcher?: AssetFetcher;
  maxStoredBytes?: number;
  reserveBytes?: number;
  maxSubmissions?: number;
  assetMaxBytes?: number;
} = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "320-archive-gating-test-"));
  roots.push(root);
  const databasePath = path.join(root, "archive.db");
  const archiveRoot = path.join(root, "archives");

  const browserCapture = options.browserCapture ?? new TrackingCapture({
    bytes: Buffer.from("<html><head><title>Pro Page</title></head><body>pro body</body></html>"),
    contentType: "text/html",
    finalUrl: "https://example.com/page",
    rendered: Buffer.from("<html><body>hydrated pro view</body></html>"),
    renderedAssets: [{
      originalUrl: "https://example.com/style.css",
      finalUrl: "https://example.com/style.css",
      mimeType: "text/css",
      bytes: Buffer.from("body{color:black}"),
    }],
  });

  const httpCapture = options.httpCapture ?? new TrackingCapture({
    bytes: Buffer.from('<html><head><title>Free Page</title></head><body><img src="/a.png" alt="a"><img src="/b.png" alt="b">free body</body></html>'),
    contentType: "text/html",
    finalUrl: "https://example.com/page",
  });

  const service = new ArchiveService(
    new SqliteArchiveRepository(databasePath),
    new LocalSnapshotStore(archiveRoot),
    browserCapture,
    new ImmediateSemaphore(4),
    {
      windowMs: 60_000,
      maxSubmissions: options.maxSubmissions ?? 100,
      maxStoredBytes: options.maxStoredBytes ?? 10 * 1024 * 1024 * 1024,
      reserveBytes: options.reserveBytes ?? 1024,
      timeoutMs: 1_000,
    },
    options.assetFetcher,
    { maxCount: 20, maxBytes: options.assetMaxBytes ?? 50 * 1024 * 1024, timeoutMs: 10_000 },
    httpCapture,
  );
  services.push(service);
  return { root, databasePath, archiveRoot, service, browserCapture, httpCapture };
}

function seedUser(service: ArchiveService, userId: string, plan: "free" | "pro" = "free") {
  service.syncUser({
    userId,
    email: `${userId}@example.test`,
    name: userId,
    avatarUrl: null,
    membership: { role: "member", status: "active" },
  });
  if (plan === "pro") {
    service.upsertSubscription({ userId, plan: "pro", status: "active" });
  }
}

function setArchiveStoredBytes(databasePath: string, archiveId: string, storedBytes: number) {
  const db = new DatabaseSync(databasePath);
  try {
    db.prepare("UPDATE archives SET stored_bytes=? WHERE id=?").run(storedBytes, archiveId);
  } finally {
    db.close();
  }
}

afterEach(async () => {
  for (const service of services.splice(0)) service.close();
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("plan quota enforcement and feature gating", () => {
  it("blocks Free users above 30 archives, allows duplicate lookup, and unlocks on Pro upgrade", async () => {
    const { service } = await createFixture();
    seedUser(service, "free-user", "free");

    let firstId = "";
    for (let i = 1; i <= PLAN_LIMITS.free.maxArchives!; i += 1) {
      const created = await service.create(`https://example.com/item-${i}`, "", "free-user");
      expect(created.archive.status).toBe("saved");
      if (i === 1) firstId = created.archive.id;
    }

    // Re-submitting an existing saved URL still returns it without counting as a new archive
    const existing = await service.create("https://example.com/item-1", "", "free-user");
    expect(existing.created).toBe(false);
    expect(existing.archive.id).toBe(firstId);

    // 31st distinct archive is blocked by plan_archive_limit
    await expect(service.create("https://example.com/item-31", "", "free-user")).rejects.toMatchObject({
      name: "PlanLimitError",
      code: "plan_archive_limit",
      upgradeRequired: true,
    });

    // Upgrading to Pro lifts the archive count limit
    service.upsertSubscription({ userId: "free-user", plan: "pro", status: "active" });
    const afterUpgrade = await service.create("https://example.com/item-31", "", "free-user");
    expect(afterUpgrade.created).toBe(true);
    expect(afterUpgrade.archive.status).toBe("saved");
  });

  it("blocks Free users at 200MB storage before global budget, unlocks on Pro, and caps Pro at 5GB", async () => {
    const { service, databasePath, httpCapture, browserCapture } = await createFixture();
    seedUser(service, "storage-user", "free");

    const first = await service.create("https://example.com/seed", "", "storage-user");
    expect(first.archive.status).toBe("saved");
    const callsBeforeLimit = httpCapture.calls;

    // Simulate user reaching Free 200MB limit
    setArchiveStoredBytes(databasePath, first.archive.id, PLAN_LIMITS.free.maxStorageBytes);

    await expect(service.create("https://example.com/over-free-storage", "", "storage-user")).rejects.toMatchObject({
      name: "PlanLimitError",
      code: "plan_storage_limit",
      upgradeRequired: true,
    });
    expect(httpCapture.calls).toBe(callsBeforeLimit);

    // Upgrading to Pro (5GB) allows creating more archives
    service.upsertSubscription({ userId: "storage-user", plan: "pro", status: "active" });
    const proSaved = await service.create("https://example.com/over-free-storage", "", "storage-user");
    expect(proSaved.archive.status).toBe("saved");
    expect(browserCapture.calls).toBe(1);

    // Reaching Pro 5GB limit blocks without upgradeRequired (already Pro)
    setArchiveStoredBytes(databasePath, proSaved.archive.id, PLAN_LIMITS.pro.maxStorageBytes);
    await expect(service.create("https://example.com/over-pro-storage", "", "storage-user")).rejects.toMatchObject({
      name: "PlanLimitError",
      code: "plan_storage_limit",
      upgradeRequired: false,
    });
  });

  it("blocks Free users above 3 folders and unlocks on Pro upgrade", async () => {
    const { service } = await createFixture();
    seedUser(service, "folder-user", "free");

    for (let i = 1; i <= PLAN_LIMITS.free.maxFolders!; i += 1) {
      expect(service.createFolder("folder-user", `Folder ${i}`).name).toBe(`Folder ${i}`);
    }

    expect(() => service.createFolder("folder-user", "Folder 4")).toThrow(PlanLimitError);
    try {
      service.createFolder("folder-user", "Folder 4");
    } catch (error) {
      expect(error).toMatchObject({
        code: "plan_folder_limit",
        upgradeRequired: true,
      });
    }

    service.upsertSubscription({ userId: "folder-user", plan: "pro", status: "active" });
    expect(service.createFolder("folder-user", "Folder 4").name).toBe("Folder 4");
  });

  it("skips browser capture for Free users and caps lightweight assets at 10MB while Pro uses browser capture", async () => {
    const fetchedUrls: string[] = [];
    const sixMb = Buffer.alloc(6 * 1024 * 1024, 0x11);
    const assetFetcher: AssetFetcher = {
      async fetch(url) {
        fetchedUrls.push(url);
        return {
          originalUrl: url,
          finalUrl: url,
          mimeType: "image/png",
          bytes: sixMb,
        };
      },
    };
    const { service, archiveRoot, browserCapture, httpCapture } = await createFixture({ assetFetcher });
    seedUser(service, "free-capture", "free");
    seedUser(service, "pro-capture", "pro");

    // Free user: uses HTTP capture only, never calls Playwright browser capture, no rendered.html, max 10MB assets (so 2nd 6MB image is skipped)
    const freeResult = await service.create("https://example.com/free-page", "", "free-capture");
    expect(freeResult.archive.status).toBe("saved");
    expect(httpCapture.calls).toBe(1);
    expect(browserCapture.calls).toBe(0);
    await expect(readFile(path.join(archiveRoot, freeResult.archive.id, "rendered.html"))).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(path.join(archiveRoot, freeResult.archive.id, "readable.html"), "utf8")).toContain("free body");
    const freeAssets = JSON.parse(await readFile(path.join(archiveRoot, freeResult.archive.id, "assets.json"), "utf8")).assets;
    expect(freeAssets).toHaveLength(1);
    expect(fetchedUrls).toHaveLength(2);

    // Pro user: uses browser capture and saves rendered.html
    const proResult = await service.create("https://example.com/pro-page", "", "pro-capture");
    expect(proResult.archive.status).toBe("saved");
    expect(browserCapture.calls).toBe(1);
    expect(httpCapture.calls).toBe(1);
    expect(browserCapture.lastContext).toMatchObject({
      archiveId: proResult.archive.id,
      renderedCaptureEnabled: true,
      maxAssetTotalBytes: PLAN_LIMITS.pro.maxAssetTotalBytes,
    });
    expect(await readFile(path.join(archiveRoot, proResult.archive.id, "rendered.html"), "utf8")).toContain("hydrated pro view");
  });

  it("allows reading, searching, sharing, and deleting existing items after Pro -> Free downgrade while blocking new creations until under limit", async () => {
    const { service } = await createFixture();
    seedUser(service, "downgrade-user", "pro");

    // Create 4 folders and 31 archives while on Pro
    const folders: ReturnType<ArchiveService["createFolder"]>[] = [];
    for (let i = 1; i <= 4; i += 1) {
      folders.push(service.createFolder("downgrade-user", `Pro Folder ${i}`));
    }
    const archives: Awaited<ReturnType<ArchiveService["create"]>>["archive"][] = [];
    for (let i = 1; i <= 31; i += 1) {
      const created = await service.create(`https://example.com/pro-${i}`, "pro-tag", "downgrade-user", folders[0].id, "private");
      expect(created.archive.status).toBe("saved");
      archives.push(created.archive);
    }

    // Downgrade to Free (canceled and period already expired)
    service.upsertSubscription({
      userId: "downgrade-user",
      plan: "pro",
      status: "canceled",
      currentPeriodEnd: "2020-01-01T00:00:00.000Z",
    });
    expect(service.getUserEntitlement("downgrade-user").plan).toBe("free");

    // Existing archives remain readable (including previously rendered snapshots), shareable, searchable
    expect(service.findOwnedById("downgrade-user", archives[0].id)?.id).toBe(archives[0].id);
    expect(await service.findContent(archives[0].id, "rendered", "downgrade-user")).not.toBeNull();
    expect(await service.findContent(archives[0].id, "readable", "downgrade-user")).not.toBeNull();
    expect(service.setVisibility("downgrade-user", archives[0].id, "public")).toBe(true);
    expect(service.listPublic({ q: "Pro Page" }).items.some((item) => item.id === archives[0].id)).toBe(true);
    expect(service.renameFolder("downgrade-user", folders[0].id, "Renamed Folder")?.name).toBe("Renamed Folder");

    // New archive and folder creation are blocked
    await expect(service.create("https://example.com/new-after-downgrade", "", "downgrade-user")).rejects.toMatchObject({
      code: "plan_archive_limit",
      upgradeRequired: true,
    });
    expect(() => service.createFolder("downgrade-user", "Folder 5")).toThrow(PlanLimitError);

    // Deleting brings usage back under Free limits and re-enables creation
    expect(await service.deleteArchive(archives[0].id)).toBe("deleted");
    expect(await service.deleteArchive(archives[1].id)).toBe("deleted");
    expect(service.deleteFolder("downgrade-user", folders[3].id)).toBe(true);
    expect(service.deleteFolder("downgrade-user", folders[2].id)).toBe(true);

    const newArchive = await service.create("https://example.com/new-after-cleanup", "", "downgrade-user");
    expect(newArchive.archive.status).toBe("saved");
    expect(service.createFolder("downgrade-user", "Folder After Cleanup").name).toBe("Folder After Cleanup");
  });
});
