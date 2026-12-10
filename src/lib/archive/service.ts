import { resolveArchiveConfig, type ArchiveConfigInput } from "./config";
import { SqliteArchiveRepository } from "./database";
import { SafeAssetFetcher } from "./asset-fetcher";
import { BrowserCaptureClient } from "./browser-capture";
import { CaptureError, SafeCaptureClient } from "./fetcher";
import { discoverAssetCandidates, rewriteAssetReferences } from "./assets";
import { extractHtmlMetadata } from "./html";
import { ImmediateSemaphore } from "./limiter";
import { createReadableHtml, extractReadableText } from "./readable";
import { LocalSnapshotStore } from "./storage";
import {
  CAPTURE_FAILURE_MESSAGES,
  PLAN_LIMIT_MESSAGES,
  PlanLimitError,
  type Archive,
  type ArchiveCreationResult,
  type ArchiveDeletionOutcome,
  type ArchiveRetryResult,
  type ArchiveRepository,
  type AssetFetcher,
  type CaptureClient,
  type CaptureFailureCode,
  isRetryableCaptureFailure,
  type PublicArchiveQuery,
  type PublicArchiveResult,
  type SnapshotContent,
  type SnapshotContentKind,
  type SnapshotStore,
  type StoredAsset,
} from "./types";
import { normalizeArchiveUrl } from "./url";
import { parseTags } from "./tags";
import {
  getPlanLimits,
  resolveEffectivePlan,
  type Subscription,
  type UpsertSubscriptionInput,
  type UserEntitlement,
  type UserUsage,
} from "../billing/plans";
import { cancelPolarSubscription } from "../billing/polar";

const ACTIVE_POLAR_SUBSCRIPTION_STATUSES = new Set(["active", "trialing", "past_due"]);

export class ArchiveService {
  constructor(
    private readonly repository: ArchiveRepository,
    private readonly store: SnapshotStore,
    private readonly capture: CaptureClient,
    private readonly limiter: ImmediateSemaphore,
    private readonly budget: { windowMs: number; maxSubmissions: number; maxStoredBytes: number; reserveBytes: number; timeoutMs: number },
    private readonly assetFetcher?: AssetFetcher,
    private readonly assetLimits = { maxCount: 20, maxBytes: 50 * 1024 * 1024, timeoutMs: 10_000 },
    private readonly httpCapture?: CaptureClient,
    private readonly cancelSubscription: (polarSubscriptionId: string) => Promise<void> = cancelPolarSubscription,
  ) {}

  private assertArchiveQuota(entitlement: UserEntitlement) {
    const { limits, usage, plan } = entitlement;
    if (limits.maxArchives !== null && usage.archiveCount >= limits.maxArchives) {
      throw new PlanLimitError("plan_archive_limit", PLAN_LIMIT_MESSAGES.plan_archive_limit, plan === "free");
    }
    if (usage.storedBytes >= limits.maxStorageBytes) {
      const message = plan === "free"
        ? PLAN_LIMIT_MESSAGES.plan_storage_limit
        : "플랜 저장 용량 한도에 도달했습니다. 기존 아카이브를 정리한 뒤 다시 시도해 주세요.";
      throw new PlanLimitError("plan_storage_limit", message, plan === "free");
    }
  }

  async create(originalUrl: string, tagsInput = "", ownerId?: string, folderId: string | null = null, visibility: "private" | "public" = "private"): Promise<ArchiveCreationResult> {
    if (process.env.NODE_ENV === "production" && !ownerId) throw new TypeError("Archive owner is required");
    const normalizedUrl = normalizeArchiveUrl(originalUrl);
    const tags = parseTags(tagsInput);
    const effectiveOwnerId = ownerId ?? "e2e";
    const existing = this.repository.findOwnedByNormalizedUrl(effectiveOwnerId, normalizedUrl);
    const entitlement = this.getUserEntitlement(effectiveOwnerId);
    if (!existing || existing.status === "failed") {
      this.assertArchiveQuota(entitlement);
    }
    const result = this.repository.createOrGet({ ownerId, folderId, visibility: ownerId ? visibility : (process.env.NODE_ENV === "production" ? "private" : "public"), originalUrl, normalizedUrl, tags });
    if (!result.created) return result;

    return { archive: await this.captureArchive(result.archive, tags, entitlement), created: true };
  }

  async retry(ownerId: string, id: string): Promise<ArchiveRetryResult | null> {
    const current = this.repository.findOwnedById(ownerId, id);
    if (!current) return null;
    if (current.status !== "failed" || !isRetryableCaptureFailure(current.failureCode)) return { archive: current, started: false };
    const entitlement = this.getUserEntitlement(ownerId);
    this.assertArchiveQuota(entitlement);
    const claimed = this.repository.claimRetry(ownerId, id);
    if (!claimed) {
      const latest = this.repository.findOwnedById(ownerId, id);
      return latest ? { archive: latest, started: false } : null;
    }
    return { archive: await this.captureArchive(claimed, claimed.tags, entitlement), started: true };
  }

  private async captureArchive(archive: Archive, tags: Archive["tags"], entitlement: UserEntitlement): Promise<Archive> {
    const release = this.limiter.tryAcquire();
    if (!release) return this.fail(archive.id, "overloaded");
    const reservation = this.repository.reserveBudget(this.budget);
    if (!reservation) {
      release();
      return this.fail(archive.id, "rate_limited");
    }

    const renderedEnabled = entitlement.limits.renderedCaptureEnabled;
    const maxAssetBytes = Math.min(this.assetLimits.maxBytes, entitlement.limits.maxAssetTotalBytes);
    const captureClient = renderedEnabled ? this.capture : (this.httpCapture ?? this.capture);

    try {
      const page = await captureClient.capture(archive.normalizedUrl, undefined, {
        archiveId: archive.id,
        renderedCaptureEnabled: renderedEnabled,
        maxAssetTotalBytes: maxAssetBytes,
      });
      const meta = extractHtmlMetadata(page.bytes);
      const source = new TextDecoder().decode(page.bytes);
      const assets = renderedEnabled && page.renderedAssets
        ? page.renderedAssets
        : await this.captureLegacyAssets(source, page.finalUrl, maxAssetBytes);
      const assetBytes = assets.reduce((total, asset) => total + asset.bytes.byteLength, 0);
      const rewritten = Buffer.from(rewriteAssetReferences(source, page.finalUrl, archive.id, assets));
      const readable = createReadableHtml(rewritten);
      const rendered = renderedEnabled ? (page.rendered ?? null) : null;
      const snapshot = {
        ...meta,
        capturedAt: new Date().toISOString(),
        finalUrl: page.finalUrl,
        byteLength: page.bytes.byteLength,
      };

      const manifest = await this.store.save(archive.id, page.bytes, readable, snapshot, assets, rendered);
      await this.store.read(archive.id, "original");
      await this.store.read(archive.id, "readable");
      if (rendered) await this.store.read(archive.id, "rendered");
      for (const asset of manifest.assets) await this.store.readAsset(archive.id, asset.key);
      const storedByteLength = manifest.storedByteLength ?? page.bytes.byteLength + assetBytes + (rendered?.byteLength ?? 0);
      const currentUsage = this.repository.getUserUsage(archive.ownerId);
      if (currentUsage.storedBytes + storedByteLength > entitlement.limits.maxStorageBytes) {
        reservation.release();
        await this.store.cleanup(archive.id);
        this.fail(archive.id, "quota_exceeded");
        const message = entitlement.plan === "free"
          ? PLAN_LIMIT_MESSAGES.plan_storage_limit
          : "플랜 저장 용량 한도에 도달했습니다. 기존 아카이브를 정리한 뒤 다시 시도해 주세요.";
        throw new PlanLimitError("plan_storage_limit", message, entitlement.plan === "free");
      }
      const saved = reservation.finalizeSaved({
        archiveId: archive.id,
        snapshot,
        indexText: extractReadableText(readable),
        tags,
        byteLength: storedByteLength,
      });
      if (!saved) {
        await this.store.cleanup(archive.id);
        return this.fail(archive.id, "quota_exceeded");
      }
      return saved;
    } catch (error) {
      if (error instanceof PlanLimitError) throw error;
      reservation.release();
      await this.store.cleanup(archive.id).catch(() => undefined);
      const code: CaptureFailureCode = error instanceof CaptureError ? error.code : "capture_failed";
      return this.fail(archive.id, code);
    } finally {
      release();
    }
  }

  private async captureLegacyAssets(source: string, finalUrl: string, maxBytes = this.assetLimits.maxBytes): Promise<Awaited<ReturnType<AssetFetcher["fetch"]>>[]> {
    if (!this.assetFetcher) return [];
    const effectiveMaxBytes = Math.min(this.assetLimits.maxBytes, maxBytes);
    const assets: Awaited<ReturnType<AssetFetcher["fetch"]>>[] = [];
    const assetController = new AbortController();
    const assetDeadline = setTimeout(() => assetController.abort(), this.assetLimits.timeoutMs);
    let assetBytes = 0;
    try {
      for (const candidate of discoverAssetCandidates(source, finalUrl, this.assetLimits.maxCount)) {
        if (assetController.signal.aborted) break;
        try {
          const asset = await this.assetFetcher.fetch(candidate.url, assetController.signal);
          const compatible = candidate.kind === "image"
            ? asset.mimeType.startsWith("image/")
            : asset.mimeType === "application/pdf" || asset.mimeType === "text/plain";
          if (!compatible) continue;
          if (assetBytes + asset.bytes.byteLength > effectiveMaxBytes) break;
          assets.push(asset);
          assetBytes += asset.bytes.byteLength;
        } catch {
          // A single optional asset must not make the primary archive fail.
        }
      }
    } finally {
      clearTimeout(assetDeadline);
    }
    return assets;
  }

  listPublic(query: PublicArchiveQuery = {}): PublicArchiveResult { return this.repository.listPublic(query); }
  syncUser(identity: { userId: string; email: string | null; name: string | null; avatarUrl: string | null; membership: { role: string; status: string } | null }) { return this.repository.upsertUser({ id: identity.userId, email: identity.email, name: identity.name, avatarUrl: identity.avatarUrl, membershipRole: identity.membership?.role ?? null, membershipStatus: identity.membership?.status ?? null }); }
  listFolders(ownerId: string) { return this.repository.listFolders(ownerId); }
  createFolder(ownerId: string, name: string) {
    const entitlement = this.getUserEntitlement(ownerId);
    if (entitlement.limits.maxFolders !== null && entitlement.usage.folderCount >= entitlement.limits.maxFolders) {
      throw new PlanLimitError("plan_folder_limit", PLAN_LIMIT_MESSAGES.plan_folder_limit, entitlement.plan === "free");
    }
    return this.repository.createFolder(ownerId, name);
  }
  renameFolder(ownerId: string, id: string, name: string) { return this.repository.renameFolder(ownerId, id, name); }
  deleteFolder(ownerId: string, id: string) { return this.repository.deleteFolder(ownerId, id); }
  // 321_auth 탈퇴 반영: 활성 Polar 구독이 있으면 취소를 시도하고(실패해도 경고 로그만 남기고 계속 진행),
  // 스냅샷 파일을 지운 뒤 DB 행을 지운다. 파일/DB 정리가 실패하면 ack 전이라 다음 동기화에서 다시 시도된다.
  // ponytail: storage_budget.used_bytes 는 되돌리지 않는다(아카이브별 저장 바이트를 따로 기록하지 않음). 한도가 문제되면 디스크 기준 재계산을 추가.
  async deleteUser(id: string) {
    const subscription = this.repository.getSubscription(id);
    if (subscription?.polarSubscriptionId && ACTIVE_POLAR_SUBSCRIPTION_STATUSES.has(subscription.status)) {
      try {
        await this.cancelSubscription(subscription.polarSubscriptionId);
      } catch (error) {
        console.warn(
          `failed to cancel Polar subscription ${subscription.polarSubscriptionId} for user ${id}:`,
          error instanceof Error ? error.message : "unknown error",
        );
      }
    }
    for (const archive of this.repository.listOwned(id)) await this.store.cleanup(archive.id);
    this.repository.deleteUser(id);
  }
  setVisibility(ownerId: string, id: string, visibility: "private" | "public") { return this.repository.setVisibility(ownerId, id, visibility); }

  // 관리자 작업: 권한 확인은 호출하는 서버 액션이 맡는다(src/lib/admin.ts).
  updateTags(id: string, tagsInput: string): Archive | null { return this.repository.replaceTags(id, parseTags(tagsInput)); }

  async deleteArchive(id: string): Promise<ArchiveDeletionOutcome> {
    const archive = this.repository.findById(id);
    const measured = archive?.status === "saved" && archive.storedBytes == null ? await this.store.measure(id) : undefined;
    const deleted = this.repository.deleteArchive(id, measured);
    if (!deleted && !this.repository.hasPendingFileCleanup(id)) return "not_found";
    return await this.cleanupFiles(id) ? "deleted" : "files_pending";
  }

  async retryPendingFileCleanups(): Promise<number> {
    let remaining = 0;
    for (const id of this.repository.listPendingFileCleanups()) if (!await this.cleanupFiles(id)) remaining += 1;
    return remaining;
  }

  private async cleanupFiles(id: string): Promise<boolean> {
    try {
      await this.store.cleanup(id);
    } catch (error) {
      console.error(`archive file cleanup failed for ${id}:`, error instanceof Error ? error.message : "unknown error");
      return false;
    }
    this.repository.completeFileCleanup(id);
    return true;
  }
  listOwned(ownerId: string, folderId?: string | null): Archive[] { return this.repository.listOwned(ownerId, folderId); }
  findOwnedById(ownerId: string, id: string): Archive | null { return this.repository.findOwnedById(ownerId, id); }
  findPublicById(id: string): Archive | null { return this.repository.findPublicById(id); }

  private fail(id: string, code: CaptureFailureCode) {
    return this.repository.markFailed(id, code, CAPTURE_FAILURE_MESSAGES[code])!;
  }

  findById(id: string): Archive | null { return this.repository.findById(id); }

  async findContent(id: string, kind: SnapshotContentKind, ownerId?: string): Promise<{ archive: Archive; content: SnapshotContent } | null> {
    return ownerId ? this.findOwnedContent(ownerId, id, kind) : this.findPublicContent(id, kind);
  }

  async findAsset(id: string, key: string, ownerId?: string): Promise<{ archive: Archive; stored: StoredAsset } | null> {
    return ownerId ? this.findOwnedAsset(ownerId, id, key) : this.findPublicAsset(id, key);
  }

  async findPublicContent(id: string, kind: SnapshotContentKind): Promise<{ archive: Archive; content: SnapshotContent } | null> {
    const archive = this.repository.findPublicById(id);
    if (!archive || !archive.snapshot) return null;
    return { archive, content: await this.store.read(id, kind) };
  }

  async findOwnedContent(ownerId: string, id: string, kind: SnapshotContentKind): Promise<{ archive: Archive; content: SnapshotContent } | null> {
    const archive = this.repository.findOwnedById(ownerId, id);
    if (!archive || archive.status !== "saved" || !archive.snapshot) return null;
    return { archive, content: await this.store.read(id, kind) };
  }

  async findPublicAsset(id: string, key: string): Promise<{ archive: Archive; stored: StoredAsset } | null> {
    const archive = this.repository.findPublicById(id);
    if (!archive || !archive.snapshot) return null;
    return { archive, stored: await this.store.readAsset(id, key) };
  }

  async findOwnedAsset(ownerId: string, id: string, key: string): Promise<{ archive: Archive; stored: StoredAsset } | null> {
    const archive = this.repository.findOwnedById(ownerId, id);
    if (!archive || archive.status !== "saved" || !archive.snapshot) return null;
    return { archive, stored: await this.store.readAsset(id, key) };
  }

  findUser(id: string) { return this.repository.findUser(id); }
  getSubscription(userId: string): Subscription | null { return this.repository.getSubscription(userId); }
  findSubscriptionByPolarCustomerId(polarCustomerId: string): Subscription | null { return this.repository.findSubscriptionByPolarCustomerId(polarCustomerId); }
  upsertSubscription(input: UpsertSubscriptionInput): Subscription { return this.repository.upsertSubscription(input); }
  recordWebhookEventIfNew(eventId: string, eventType: string): boolean { return this.repository.recordWebhookEventIfNew(eventId, eventType); }
  runWebhookTransaction<T>(eventId: string, eventType: string, work: () => T): { duplicate: true } | { duplicate: false; result: T } {
    return this.repository.runWebhookTransaction(eventId, eventType, work);
  }
  getUserUsage(ownerId: string): UserUsage { return this.repository.getUserUsage(ownerId); }
  listUsersWithStats(query?: { q?: string }) { return this.repository.listUsersWithStats(query); }
  getUserWithStats(userId: string) { return this.repository.getUserWithStats(userId); }
  getUserEntitlement(userId: string, now?: Date | number): UserEntitlement {
    const subscription = this.repository.getSubscription(userId);
    const plan = resolveEffectivePlan(subscription, now);
    const usage = this.repository.getUserUsage(userId);
    return { plan, subscription, usage, limits: getPlanLimits(plan) };
  }

  close() {
    void this.capture.close?.();
    void this.httpCapture?.close?.();
    this.repository.close();
  }
}

export interface ArchiveServiceDependencies {
  capture?: CaptureClient;
  httpCapture?: CaptureClient;
  assetFetcher?: AssetFetcher;
  cancelSubscription?: (polarSubscriptionId: string) => Promise<void>;
}

export function createArchiveService(input: ArchiveConfigInput = {}, dependencies: ArchiveServiceDependencies = {}): ArchiveService {
  const config = resolveArchiveConfig(input);
  const assetFetcher = dependencies.assetFetcher ?? new SafeAssetFetcher({ ...config, maxBytes: config.assetMaxBytes, timeoutMs: config.assetTimeoutMs });
  const capture = dependencies.capture ?? new BrowserCaptureClient({ ...config, assetFetcher });
  const httpCapture = dependencies.httpCapture ?? dependencies.capture ?? new SafeCaptureClient(config);
  return new ArchiveService(
    new SqliteArchiveRepository(config.databasePath),
    new LocalSnapshotStore(config.archiveRoot),
    capture,
    new ImmediateSemaphore(config.maxConcurrent),
    {
      windowMs: config.rateWindowMs,
      maxSubmissions: config.maxSubmissionsPerWindow,
      maxStoredBytes: config.maxStoredBytes,
      reserveBytes: Math.min(config.maxStoredBytes, config.maxBytes + config.assetTotalMaxBytes + config.renderedMaxBytes),
      timeoutMs: config.timeoutMs,
    },
    assetFetcher,
    { maxCount: config.assetMaxCount, maxBytes: config.assetTotalMaxBytes, timeoutMs: config.assetTimeoutMs },
    httpCapture,
    dependencies.cancelSubscription,
  );
}

let defaultService: ArchiveService | undefined;

export function getArchiveService() {
  if (defaultService) return defaultService;
  if (process.env.ARCHIVE_E2E === "1" && process.env.NODE_ENV !== "production") {
    const port = Number(process.env.ARCHIVE_E2E_FIXTURE_PORT);
    const config = resolveArchiveConfig();
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error("Invalid E2E fixture port");
    const resolver = async (hostname: string) => hostname.endsWith(".fixture.test")
      ? [{ address: "93.184.216.34", family: 4 as const }]
      : Promise.reject(new Error("E2E only permits fixture hosts"));
    const connectionAddress = (_validatedAddress: string, url: URL) => {
      if (!url.hostname.endsWith(".fixture.test") || Number(url.port) !== port) throw new Error("Invalid E2E fixture origin");
      return { address: "127.0.0.1", family: 4 as const };
    };
    const assetFetcher = new SafeAssetFetcher({ ...config, maxBytes: config.assetMaxBytes, timeoutMs: config.assetTimeoutMs, resolver, connectionAddress });
    const httpCapture = new SafeCaptureClient({ ...config, resolver, connectionAddress });
    const capture = new BrowserCaptureClient({
      ...config,
      resolver,
      connectionAddress,
      assetFetcher,
      browserHostResolverRules: "MAP *.fixture.test 127.0.0.1",
    });
    defaultService = createArchiveService(config, { capture, httpCapture, assetFetcher });
    if (process.env.ARCHIVE_E2E_PLAN !== "free") {
      defaultService.syncUser({ userId: "e2e", email: null, name: "E2E", avatarUrl: null, membership: { role: "member", status: "active" } });
      if (!defaultService.getSubscription("e2e")) {
        defaultService.upsertSubscription({
          userId: "e2e",
          plan: "pro",
          status: "active",
          polarCustomerId: "cus_e2e_default",
          polarSubscriptionId: "sub_e2e_default",
        });
      }
    }
  }
  return defaultService ??= createArchiveService();
}
