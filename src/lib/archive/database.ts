import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { ARCHIVE_LIST_MAX_PAGE, ARCHIVE_LIST_PAGE_SIZE, ARCHIVE_SEARCH_MAX_TOKENS, ARCHIVE_SEARCH_QUERY_MAX_LENGTH, ARCHIVE_STATUSES, CAPTURE_FAILURE_MESSAGES, RETRYABLE_CAPTURE_FAILURE_CODES, type AdminUserRecord, type Archive, type ArchiveRepository, type ArchiveVisibility, type CaptureFailureCode, type Folder, type PublicArchiveItem, type PublicArchiveQuery, type Snapshot, type Tag, type User } from "./types";
import { normalizeTagSlug } from "./tags";
import { BILLING_INTERVALS, PLAN_IDS, SUBSCRIPTION_STATUSES, type BillingInterval, type PlanId, type Subscription, type SubscriptionStatus, type UpsertSubscriptionInput, type UserUsage } from "../billing/plans";
type Row = Record<string, unknown>;
const str = (v: unknown) => typeof v === "string" ? v : null;

function subscription(row: Row): Subscription {
  const plan = String(row.plan) as PlanId;
  if (!PLAN_IDS.includes(plan)) throw new Error("Unknown plan");
  const billingIntervalRaw = str(row.billing_interval);
  if (billingIntervalRaw !== null && !(BILLING_INTERVALS as readonly string[]).includes(billingIntervalRaw)) {
    throw new Error("Unknown billing interval");
  }
  const status = String(row.status) as SubscriptionStatus;
  if (!SUBSCRIPTION_STATUSES.includes(status)) throw new Error("Unknown subscription status");
  return {
    userId: String(row.user_id),
    plan,
    billingInterval: billingIntervalRaw as BillingInterval | null,
    status,
    polarCustomerId: str(row.polar_customer_id),
    polarSubscriptionId: str(row.polar_subscription_id),
    polarProductId: str(row.polar_product_id),
    currentPeriodEnd: str(row.current_period_end),
    cancelAtPeriodEnd: Number(row.cancel_at_period_end) === 1,
    updatedAt: String(row.updated_at),
  };
}

function archive(row: Row, tags: Tag[] = []): Archive {
  const status = String(row.status) as Archive["status"];
  if (!ARCHIVE_STATUSES.includes(status)) throw new Error("Unknown status");
  return { id: String(row.id), ownerId: String(row.owner_id), folderId: str(row.folder_id), visibility: String(row.visibility) as ArchiveVisibility, originalUrl: String(row.original_url), normalizedUrl: String(row.normalized_url), status, createdAt: String(row.created_at), snapshot: status === "saved" ? { title: str(row.title), description: str(row.description), capturedAt: String(row.captured_at), finalUrl: String(row.final_url), byteLength: Number(row.byte_length) } : null, storedBytes: row.stored_bytes === null || row.stored_bytes === undefined ? null : Number(row.stored_bytes), failureCode: str(row.failure_code) as CaptureFailureCode | null, failureMessage: str(row.failure_message), tags };
}

export class SqliteArchiveRepository implements ArchiveRepository {
  private readonly database: DatabaseSync;

  constructor(path: string) {
    this.database = new DatabaseSync(path);
    this.database.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;");
    this.migrate();
  }

  private migrate() {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const version = Number((this.database.prepare("PRAGMA user_version").get() as Row).user_version ?? 0);
      if (version < 5) {
        this.database.exec("DROP TABLE IF EXISTS archive_search; DROP TABLE IF EXISTS archive_tags; DROP TABLE IF EXISTS tags; DROP TABLE IF EXISTS capture_events; DROP TABLE IF EXISTS budget_reservations; DROP TABLE IF EXISTS storage_budget; DROP TABLE IF EXISTS archives_v1; DROP TABLE IF EXISTS archives;");
      }
      this.database.exec(`
        CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT,name TEXT,avatar_url TEXT,status TEXT NOT NULL CHECK(status IN ('active','disabled')),membership_role TEXT,membership_status TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS folders(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100),created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(owner_id,name)) STRICT;
        CREATE TABLE IF NOT EXISTS archives(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,visibility TEXT NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','public')),original_url TEXT NOT NULL,normalized_url TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','saved','failed')),created_at TEXT NOT NULL,title TEXT,description TEXT,captured_at TEXT,final_url TEXT,byte_length INTEGER,failure_code TEXT,failure_message TEXT,stored_bytes INTEGER,UNIQUE(owner_id,normalized_url)) STRICT;
        CREATE TABLE IF NOT EXISTS capture_events(id INTEGER PRIMARY KEY,created_at INTEGER NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS storage_budget(singleton INTEGER PRIMARY KEY CHECK(singleton=1),used_bytes INTEGER NOT NULL,reserved_bytes INTEGER NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS budget_reservations(id TEXT PRIMARY KEY,bytes INTEGER NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL) STRICT;
        INSERT OR IGNORE INTO storage_budget VALUES(1,0,0);
        CREATE TABLE IF NOT EXISTS tags(id INTEGER PRIMARY KEY,name TEXT NOT NULL,slug TEXT NOT NULL UNIQUE) STRICT;
        CREATE TABLE IF NOT EXISTS archive_tags(archive_id TEXT NOT NULL REFERENCES archives(id) ON DELETE CASCADE,tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,PRIMARY KEY(archive_id,tag_id)) STRICT;
        CREATE VIRTUAL TABLE IF NOT EXISTS archive_search USING fts5(archive_id UNINDEXED,title,original_url,body);
        CREATE INDEX IF NOT EXISTS archives_owner_order ON archives(owner_id,folder_id,created_at DESC,id DESC);
        CREATE INDEX IF NOT EXISTS archives_public_order ON archives(visibility,status,captured_at DESC,id DESC);
        CREATE INDEX IF NOT EXISTS archive_tags_by_tag ON archive_tags(tag_id,archive_id);
        CREATE TABLE IF NOT EXISTS archive_file_cleanups(archive_id TEXT PRIMARY KEY,requested_at TEXT NOT NULL) STRICT;
        CREATE TABLE IF NOT EXISTS subscriptions(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,plan TEXT NOT NULL CHECK(plan IN ('free','pro')),billing_interval TEXT CHECK(billing_interval IN ('month','year')),status TEXT NOT NULL CHECK(status IN ('active','trialing','past_due','canceled','revoked','incomplete','none')),polar_customer_id TEXT,polar_subscription_id TEXT UNIQUE,polar_product_id TEXT,current_period_end TEXT,cancel_at_period_end INTEGER NOT NULL DEFAULT 0 CHECK(cancel_at_period_end IN (0,1)),updated_at TEXT NOT NULL) STRICT;
        CREATE INDEX IF NOT EXISTS subscriptions_polar_customer ON subscriptions(polar_customer_id);
        CREATE TABLE IF NOT EXISTS billing_webhook_events(event_id TEXT PRIMARY KEY,event_type TEXT NOT NULL,received_at TEXT NOT NULL) STRICT;
      `);
      // v6: 삭제 시 저장 용량을 정확히 되돌리려고 아카이브별 저장 바이트(storage_budget 에 더한 값)를 기록한다.
      // v5 이전 행은 NULL 이며 삭제 시 디스크에서 측정한다.
      const columns = Array.from((this.database.prepare("PRAGMA table_info(archives)") as any).all() as Iterable<Row>, r => String(r.name));
      if (!columns.includes("stored_bytes")) this.database.exec("ALTER TABLE archives ADD COLUMN stored_bytes INTEGER");
      // v7: 사용자별 구독(subscriptions)과 결제 웹훅 멱등성 테이블(billing_webhook_events)을 추가한다.
      this.database.exec("PRAGMA user_version=7");
      this.database.exec("COMMIT");
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  private tags(id: string): Tag[] { return Array.from((this.database.prepare("SELECT t.name,t.slug FROM tags t JOIN archive_tags at ON at.tag_id=t.id WHERE at.archive_id=? ORDER BY t.slug") as any).all(id) as Iterable<Row>).map(r => ({ name: String(r.name), slug: String(r.slug) })); }
  private addTags(id: string, tags: Tag[]) { for (const tag of tags) { this.database.prepare("INSERT INTO tags(name,slug) VALUES(?,?) ON CONFLICT(slug) DO NOTHING").run(tag.name, tag.slug); this.database.prepare("INSERT OR IGNORE INTO archive_tags(archive_id,tag_id) SELECT ?,id FROM tags WHERE slug=?").run(id, tag.slug); } }
  private pruneTags() { this.database.prepare("DELETE FROM tags WHERE NOT EXISTS (SELECT 1 FROM archive_tags at WHERE at.tag_id=tags.id)").run(); }
  private transaction<T>(work: () => T): T { this.database.exec("BEGIN IMMEDIATE"); try { const result = work(); this.database.exec("COMMIT"); return result; } catch (error) { this.database.exec("ROLLBACK"); throw error; } }

  replaceTags(id: string, tags: Tag[]): Archive | null {
    const replaced = this.transaction(() => {
      if (!this.database.prepare("SELECT id FROM archives WHERE id=?").get(id)) return false;
      this.database.prepare("DELETE FROM archive_tags WHERE archive_id=?").run(id);
      this.addTags(id, tags);
      this.pruneTags();
      return true;
    });
    return replaced ? this.findById(id) : null;
  }

  // DB 쪽 삭제를 한 트랜잭션으로 끝내고 파일 정리는 archive_file_cleanups 큐에 남긴다.
  // 파일 삭제가 실패해도 큐에 남아 같은 요청의 재시도나 주기 정리에서 다시 처리된다.
  deleteArchive(id: string, measuredBytes?: number): boolean {
    return this.transaction(() => {
      const row = this.database.prepare("SELECT status,stored_bytes FROM archives WHERE id=?").get(id) as Row | undefined;
      if (!row) return false;
      const bytes = row.status === "saved" ? Number(row.stored_bytes ?? measuredBytes ?? 0) : 0;
      this.database.prepare("DELETE FROM archive_search WHERE archive_id=?").run(id);
      this.database.prepare("DELETE FROM archives WHERE id=?").run(id);
      this.pruneTags();
      if (bytes > 0) this.database.prepare("UPDATE storage_budget SET used_bytes=MAX(0,used_bytes-?) WHERE singleton=1").run(bytes);
      this.database.prepare("INSERT OR IGNORE INTO archive_file_cleanups VALUES(?,?)").run(id, new Date().toISOString());
      return true;
    });
  }
  hasPendingFileCleanup(id: string) { return Boolean(this.database.prepare("SELECT archive_id FROM archive_file_cleanups WHERE archive_id=?").get(id)); }
  listPendingFileCleanups(): string[] { return Array.from((this.database.prepare("SELECT archive_id FROM archive_file_cleanups ORDER BY requested_at") as any).all() as Iterable<Row>, r => String(r.archive_id)); }
  completeFileCleanup(id: string) { this.database.prepare("DELETE FROM archive_file_cleanups WHERE archive_id=?").run(id); }
  usedBytes() { return Number((this.database.prepare("SELECT used_bytes FROM storage_budget WHERE singleton=1").get() as Row).used_bytes); }
  upsertUser(i: { id: string; email: string | null; name: string | null; avatarUrl: string | null; membershipRole: string | null; membershipStatus: string | null }): User { const now = new Date().toISOString(); this.database.prepare(`INSERT INTO users VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name,avatar_url=excluded.avatar_url,status=excluded.status,membership_role=excluded.membership_role,membership_status=excluded.membership_status,updated_at=excluded.updated_at`).run(i.id, i.email, i.name, i.avatarUrl, i.membershipStatus === "active" ? "active" : "disabled", i.membershipRole, i.membershipStatus, now, now); return this.findUser(i.id)!; }
  findUser(id: string): User | null { const r = this.database.prepare("SELECT * FROM users WHERE id=?").get(id) as Row | undefined; return r ? { id: String(r.id), email: str(r.email), name: str(r.name), avatarUrl: str(r.avatar_url), status: String(r.status) as User["status"], membershipRole: str(r.membership_role), membershipStatus: str(r.membership_status), createdAt: String(r.created_at), updatedAt: String(r.updated_at) } : null; }
  createFolder(ownerId: string, name: string): Folder { const clean = name.trim(); const user = this.findUser(ownerId); if (!clean || clean.length > 100 || !user || user.status !== "active") throw new Error("Invalid folder"); const now = new Date().toISOString(), id = randomUUID(); this.database.prepare("INSERT INTO folders VALUES(?,?,?,?,?)").run(id, ownerId, clean, now, now); return { id, ownerId, name: clean, createdAt: now, updatedAt: now }; }
  listFolders(ownerId: string): Folder[] { return Array.from((this.database.prepare("SELECT * FROM folders WHERE owner_id=? ORDER BY name") as any).all(ownerId) as Iterable<Row>).map(r => ({ id: String(r.id), ownerId: String(r.owner_id), name: String(r.name), createdAt: String(r.created_at), updatedAt: String(r.updated_at) })); }
  deleteFolder(ownerId: string, id: string) { return Number(this.database.prepare("DELETE FROM folders WHERE id=? AND owner_id=?").run(id, ownerId).changes) === 1; }
  // 폴더·아카이브·태그 연결은 FK CASCADE 로 함께 지워진다. FTS 색인(archive_search)은 FK 가 없어 먼저 지운다.
  deleteUser(id: string) { this.database.exec("BEGIN IMMEDIATE"); try { this.database.prepare("DELETE FROM archive_search WHERE archive_id IN (SELECT id FROM archives WHERE owner_id=?)").run(id); this.database.prepare("DELETE FROM users WHERE id=?").run(id); this.database.exec("COMMIT"); } catch (error) { this.database.exec("ROLLBACK"); throw error; } }
  renameFolder(ownerId: string, id: string, name: string) { const clean = name.trim(); if (!clean || clean.length > 100) throw new Error("Invalid folder"); const result = this.database.prepare("UPDATE folders SET name=?,updated_at=? WHERE id=? AND owner_id=?").run(clean, new Date().toISOString(), id, ownerId); if (Number(result.changes) !== 1) return null; const row = this.database.prepare("SELECT * FROM folders WHERE id=? AND owner_id=?").get(id, ownerId) as Row; return { id: String(row.id), ownerId: String(row.owner_id), name: String(row.name), createdAt: String(row.created_at), updatedAt: String(row.updated_at) }; }
  setVisibility(ownerId: string, id: string, visibility: ArchiveVisibility) { return Number(this.database.prepare("UPDATE archives SET visibility=? WHERE id=? AND owner_id=?").run(visibility, id, ownerId).changes) === 1; }

  createOrGet(i: { ownerId?: string; folderId?: string | null; visibility?: ArchiveVisibility; originalUrl: string; normalizedUrl: string; tags?: Tag[] }): { archive: Archive; created: boolean } {
    if (process.env.NODE_ENV === "production" && !i.ownerId) throw new Error("Archive owner is required");
    const ownerId = i.ownerId ?? "e2e";
    if (!this.findUser(ownerId)) this.upsertUser({ id: ownerId, email: null, name: ownerId, avatarUrl: null, membershipRole: "member", membershipStatus: "active" });
    if (i.folderId && !this.database.prepare("SELECT id FROM folders WHERE id=? AND owner_id=?").get(i.folderId, ownerId)) throw new Error("Invalid folder");
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = this.database.prepare("INSERT OR IGNORE INTO archives(id,owner_id,folder_id,visibility,original_url,normalized_url,status,created_at) VALUES(?,?,?,?,?,?,?,?)").run(randomUUID(), ownerId, i.folderId ?? null, i.visibility ?? (i.ownerId ? "private" : "public"), i.originalUrl, i.normalizedUrl, "pending", new Date().toISOString());
      let row = this.database.prepare("SELECT * FROM archives WHERE owner_id=? AND normalized_url=?").get(ownerId, i.normalizedUrl) as Row;
      let created = Number(result.changes) === 1;
      if (!created && row.status === "failed") {
        this.database.prepare("UPDATE archives SET status='pending',failure_code=NULL,failure_message=NULL WHERE id=? AND status='failed'").run(row.id);
        row = this.database.prepare("SELECT * FROM archives WHERE id=?").get(row.id) as Row;
        created = true;
      }
      this.addTags(String(row.id), i.tags ?? []);
      this.database.exec("COMMIT");
      return { archive: archive(row, this.tags(String(row.id))), created };
    } catch (error) { this.database.exec("ROLLBACK"); throw error; }
  }
  findById(id: string) { const r = this.database.prepare("SELECT * FROM archives WHERE id=?").get(id) as Row | undefined; return r ? archive(r, this.tags(id)) : null; }
  findOwnedById(ownerId: string, id: string) { const r = this.database.prepare("SELECT * FROM archives WHERE id=? AND owner_id=?").get(id, ownerId) as Row | undefined; return r ? archive(r, this.tags(id)) : null; }
  findOwnedByNormalizedUrl(ownerId: string, normalizedUrl: string) { const r = this.database.prepare("SELECT * FROM archives WHERE owner_id=? AND normalized_url=?").get(ownerId, normalizedUrl) as Row | undefined; return r ? archive(r, this.tags(String(r.id))) : null; }
  findPublicById(id: string) { const r = this.database.prepare("SELECT * FROM archives WHERE id=? AND visibility='public' AND status='saved'").get(id) as Row | undefined; return r ? archive(r, this.tags(id)) : null; }
  listOwned(ownerId: string, folderId?: string | null) { const rows = (this.database.prepare(`SELECT * FROM archives WHERE owner_id=? ${folderId === undefined ? "" : "AND folder_id IS ?"} ORDER BY created_at DESC,id DESC`) as any).all(...(folderId === undefined ? [ownerId] : [ownerId, folderId])) as Iterable<Row>; return Array.from(rows, r => archive(r, this.tags(String(r.id)))); }

  private saveArchive(id: string, s: Snapshot, indexText: string, tags: Tag[], storedBytes: number | null = null) {
    const result = this.database.prepare("UPDATE archives SET status='saved',title=?,description=?,captured_at=?,final_url=?,byte_length=?,stored_bytes=?,failure_code=NULL,failure_message=NULL WHERE id=? AND status='pending'").run(s.title, s.description, s.capturedAt, s.finalUrl, s.byteLength, storedBytes, id);
    if (Number(result.changes) !== 1) return false;
    this.addTags(id, tags);
    this.database.prepare("DELETE FROM archive_search WHERE archive_id=?").run(id);
    const original = String((this.database.prepare("SELECT original_url FROM archives WHERE id=?").get(id) as Row).original_url);
    this.database.prepare("INSERT INTO archive_search VALUES(?,?,?,?)").run(id, s.title ?? "", original, indexText);
    return true;
  }
  markSaved(id: string, s: Snapshot, indexText = "", tags: Tag[] = []) { this.database.exec("BEGIN IMMEDIATE"); try { this.saveArchive(id, s, indexText, tags); this.database.exec("COMMIT"); return this.findById(id); } catch (error) { this.database.exec("ROLLBACK"); throw error; } }
  markFailed(id: string, code: CaptureFailureCode, message: string) { const safe = CAPTURE_FAILURE_MESSAGES[code] === message ? message : CAPTURE_FAILURE_MESSAGES.capture_failed; this.database.prepare("UPDATE archives SET status='failed',failure_code=?,failure_message=? WHERE id=? AND status='pending'").run(code, safe, id); return this.findById(id); }
  claimRetry(ownerId: string, id: string) {
    const placeholders = RETRYABLE_CAPTURE_FAILURE_CODES.map(() => "?").join(",");
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = this.database.prepare(`UPDATE archives SET status='pending',failure_code=NULL,failure_message=NULL WHERE id=? AND owner_id=? AND status='failed' AND failure_code IN (${placeholders})`).run(id, ownerId, ...RETRYABLE_CAPTURE_FAILURE_CODES);
      this.database.exec("COMMIT");
      return Number(result.changes) === 1 ? this.findOwnedById(ownerId, id) : null;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
  listPublic(i: PublicArchiveQuery) { const page = Math.min(ARCHIVE_LIST_MAX_PAGE, Math.max(1, Number.isSafeInteger(i.page) ? i.page! : 1)), tag = normalizeTagSlug(i.tag) ?? "", tokens = (i.q ?? "").slice(0, ARCHIVE_SEARCH_QUERY_MAX_LENGTH).normalize("NFKC").match(/[\p{L}\p{N}]+/gu)?.slice(0, ARCHIVE_SEARCH_MAX_TOKENS) ?? [], match = tokens.map(t => `"${t.replaceAll('"', '""')}"`).join(" AND "), joins = `${match ? "JOIN archive_search f ON f.archive_id=a.id" : ""} ${tag ? "JOIN archive_tags at ON at.archive_id=a.id JOIN tags filter_tag ON filter_tag.id=at.tag_id" : ""}`, where = `a.status='saved' AND a.visibility='public' ${match ? "AND archive_search MATCH ?" : ""} ${tag ? "AND filter_tag.slug=?" : ""}`, params = [...(match ? [match] : []), ...(tag ? [tag] : [])]; const total = Number((this.database.prepare(`SELECT COUNT(DISTINCT a.id) value FROM archives a ${joins} WHERE ${where}`).get(...params) as Row).value); const rows = (this.database.prepare(`SELECT DISTINCT a.id,a.original_url,a.title,a.description,a.captured_at FROM archives a ${joins} WHERE ${where} ORDER BY a.captured_at DESC,a.id DESC LIMIT ? OFFSET ?`) as any).all(...params, ARCHIVE_LIST_PAGE_SIZE, (page - 1) * ARCHIVE_LIST_PAGE_SIZE) as Iterable<Row>; return { items: Array.from(rows, r => ({ id: String(r.id), originalUrl: String(r.original_url), title: str(r.title), description: str(r.description), capturedAt: String(r.captured_at), tags: this.tags(String(r.id)) } as PublicArchiveItem)), total, page, pageSize: ARCHIVE_LIST_PAGE_SIZE, pageCount: Math.ceil(total / ARCHIVE_LIST_PAGE_SIZE) }; }

  reserveBudget(i: { windowMs: number; maxSubmissions: number; maxStoredBytes: number; reserveBytes: number; timeoutMs: number }) {
    this.database.exec("BEGIN IMMEDIATE");
    try { const now = Date.now(), id = randomUUID(), expires = now + i.timeoutMs + 30000; this.database.prepare("DELETE FROM capture_events WHERE created_at<?").run(now - i.windowMs); this.database.prepare("DELETE FROM budget_reservations WHERE expires_at<=?").run(now); const count = Number((this.database.prepare("SELECT COUNT(*) value FROM capture_events").get() as Row).value), used = Number((this.database.prepare("SELECT used_bytes FROM storage_budget WHERE singleton=1").get() as Row).used_bytes), reserved = Number((this.database.prepare("SELECT COALESCE(SUM(bytes),0) value FROM budget_reservations").get() as Row).value); if (count >= i.maxSubmissions || used + reserved + i.reserveBytes > i.maxStoredBytes) { this.database.exec("ROLLBACK"); return null; } this.database.prepare("INSERT INTO capture_events(created_at) VALUES(?)").run(now); this.database.prepare("INSERT INTO budget_reservations VALUES(?,?,?,?)").run(id, i.reserveBytes, now, expires); this.database.exec("COMMIT"); let done = false; return { release: () => { if (!done) { this.database.prepare("DELETE FROM budget_reservations WHERE id=?").run(id); done = true; } }, finalizeSaved: (s: { archiveId: string; snapshot: Snapshot; indexText: string; tags: Tag[]; byteLength: number }) => { if (done) return null; this.database.exec("BEGIN IMMEDIATE"); try { const reservation = this.database.prepare("SELECT id FROM budget_reservations WHERE id=?").get(id); if (!reservation) { this.database.exec("ROLLBACK"); done = true; return null; } const a = this.database.prepare("SELECT status FROM archives WHERE id=?").get(s.archiveId) as Row | undefined; if (!a || a.status !== "pending") throw new Error("Archive is not pending"); const updated = this.database.prepare("UPDATE storage_budget SET used_bytes=used_bytes+? WHERE singleton=1 AND used_bytes+?<=?").run(s.byteLength, s.byteLength, i.maxStoredBytes); if (Number(updated.changes) !== 1) { this.database.prepare("DELETE FROM budget_reservations WHERE id=?").run(id); this.database.exec("COMMIT"); done = true; return null; } if (!this.saveArchive(s.archiveId, s.snapshot, s.indexText, s.tags, s.byteLength)) throw new Error("Archive is not pending"); this.database.prepare("DELETE FROM budget_reservations WHERE id=?").run(id); this.database.exec("COMMIT"); done = true; return this.findById(s.archiveId); } catch (error) { this.database.exec("ROLLBACK"); throw error; } } }; } catch (error) { this.database.exec("ROLLBACK"); throw error; }
  }
  getSubscription(userId: string): Subscription | null {
    const row = this.database.prepare("SELECT * FROM subscriptions WHERE user_id=?").get(userId) as Row | undefined;
    return row ? subscription(row) : null;
  }

  findSubscriptionByPolarCustomerId(polarCustomerId: string): Subscription | null {
    const row = this.database.prepare("SELECT * FROM subscriptions WHERE polar_customer_id=?").get(polarCustomerId) as Row | undefined;
    return row ? subscription(row) : null;
  }

  upsertSubscription(input: UpsertSubscriptionInput): Subscription {
    const updatedAt = input.updatedAt ?? new Date().toISOString();
    this.database.prepare(`
      INSERT INTO subscriptions(user_id,plan,billing_interval,status,polar_customer_id,polar_subscription_id,polar_product_id,current_period_end,cancel_at_period_end,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET
        plan=excluded.plan,
        billing_interval=excluded.billing_interval,
        status=excluded.status,
        polar_customer_id=excluded.polar_customer_id,
        polar_subscription_id=excluded.polar_subscription_id,
        polar_product_id=excluded.polar_product_id,
        current_period_end=excluded.current_period_end,
        cancel_at_period_end=excluded.cancel_at_period_end,
        updated_at=excluded.updated_at
    `).run(
      input.userId,
      input.plan,
      input.billingInterval ?? null,
      input.status,
      input.polarCustomerId ?? null,
      input.polarSubscriptionId ?? null,
      input.polarProductId ?? null,
      input.currentPeriodEnd ?? null,
      input.cancelAtPeriodEnd ? 1 : 0,
      updatedAt,
    );
    return this.getSubscription(input.userId)!;
  }

  recordWebhookEventIfNew(eventId: string, eventType: string): boolean {
    const result = this.database
      .prepare("INSERT OR IGNORE INTO billing_webhook_events(event_id,event_type,received_at) VALUES(?,?,?)")
      .run(eventId, eventType, new Date().toISOString());
    return Number(result.changes) === 1;
  }

  runWebhookTransaction<T>(eventId: string, eventType: string, work: () => T): { duplicate: true } | { duplicate: false; result: T } {
    return this.transaction(() => {
      if (!this.recordWebhookEventIfNew(eventId, eventType)) {
        return { duplicate: true as const };
      }
      return { duplicate: false as const, result: work() };
    });
  }

  getUserUsage(ownerId: string): UserUsage {
    const row = this.database.prepare(`
      SELECT
        COUNT(*) AS archive_count,
        COALESCE(SUM(stored_bytes),0) AS stored_bytes,
        (SELECT COUNT(*) FROM folders WHERE owner_id=?) AS folder_count
      FROM archives
      WHERE owner_id=? AND status!='failed'
    `).get(ownerId, ownerId) as Row;
    return {
      archiveCount: Number(row.archive_count ?? 0),
      storedBytes: Number(row.stored_bytes ?? 0),
      folderCount: Number(row.folder_count ?? 0),
    };
  }

  private mapAdminUserRecord(row: Row): AdminUserRecord {
    const user: User = {
      id: String(row.id),
      email: str(row.email),
      name: str(row.name),
      avatarUrl: str(row.avatar_url),
      status: String(row.status) as User["status"],
      membershipRole: str(row.membership_role),
      membershipStatus: str(row.membership_status),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
    const sub: Subscription | null = row.sub_user_id
      ? subscription({
          user_id: row.sub_user_id,
          plan: row.sub_plan,
          billing_interval: row.sub_billing_interval,
          status: row.sub_status,
          polar_customer_id: row.sub_polar_customer_id,
          polar_subscription_id: row.sub_polar_subscription_id,
          polar_product_id: row.sub_polar_product_id,
          current_period_end: row.sub_current_period_end,
          cancel_at_period_end: row.sub_cancel_at_period_end,
          updated_at: row.sub_updated_at,
        })
      : null;
    return {
      user,
      subscription: sub,
      archiveCount: Number(row.archive_count ?? 0),
      storedBytes: Number(row.stored_bytes ?? 0),
      folderCount: Number(row.folder_count ?? 0),
    };
  }

  private adminUserSelectSql(): string {
    return `
      SELECT
        u.id,
        u.email,
        u.name,
        u.avatar_url,
        u.status,
        u.membership_role,
        u.membership_status,
        u.created_at,
        u.updated_at,
        s.user_id AS sub_user_id,
        s.plan AS sub_plan,
        s.billing_interval AS sub_billing_interval,
        s.status AS sub_status,
        s.polar_customer_id AS sub_polar_customer_id,
        s.polar_subscription_id AS sub_polar_subscription_id,
        s.polar_product_id AS sub_polar_product_id,
        s.current_period_end AS sub_current_period_end,
        s.cancel_at_period_end AS sub_cancel_at_period_end,
        s.updated_at AS sub_updated_at,
        COALESCE(a.archive_count, 0) AS archive_count,
        COALESCE(a.stored_bytes, 0) AS stored_bytes,
        COALESCE(f.folder_count, 0) AS folder_count
      FROM users u
      LEFT JOIN subscriptions s ON s.user_id = u.id
      LEFT JOIN (
        SELECT owner_id, COUNT(*) AS archive_count, COALESCE(SUM(stored_bytes), 0) AS stored_bytes
        FROM archives
        WHERE status != 'failed'
        GROUP BY owner_id
      ) a ON a.owner_id = u.id
      LEFT JOIN (
        SELECT owner_id, COUNT(*) AS folder_count
        FROM folders
        GROUP BY owner_id
      ) f ON f.owner_id = u.id
    `;
  }

  listUsersWithStats(query: { q?: string } = {}): AdminUserRecord[] {
    const trimmed = query.q?.trim().toLowerCase() ?? "";
    if (trimmed) {
      const escaped = trimmed.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
      const pattern = `%${escaped}%`;
      const rows = (this.database.prepare(`
        ${this.adminUserSelectSql()}
        WHERE LOWER(COALESCE(u.email, '')) LIKE ? ESCAPE '\\'
           OR LOWER(COALESCE(u.name, '')) LIKE ? ESCAPE '\\'
           OR LOWER(u.id) LIKE ? ESCAPE '\\'
        ORDER BY u.created_at DESC, u.id DESC
      `) as any).all(pattern, pattern, pattern) as Iterable<Row>;
      return Array.from(rows, (row) => this.mapAdminUserRecord(row));
    }
    const rows = (this.database.prepare(`
      ${this.adminUserSelectSql()}
      ORDER BY u.created_at DESC, u.id DESC
    `) as any).all() as Iterable<Row>;
    return Array.from(rows, (row) => this.mapAdminUserRecord(row));
  }

  getUserWithStats(userId: string): AdminUserRecord | null {
    const row = this.database.prepare(`
      ${this.adminUserSelectSql()}
      WHERE u.id = ?
    `).get(userId) as Row | undefined;
    return row ? this.mapAdminUserRecord(row) : null;
  }

  close() { this.database.close(); }
}
