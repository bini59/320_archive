import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SqliteArchiveRepository } from "./database";

const roots:string[]=[]; const repos:SqliteArchiveRepository[]=[];
async function fixture(){const root=await mkdtemp(path.join(os.tmpdir(),"archive-db-"));roots.push(root);const repo=new SqliteArchiveRepository(path.join(root,"db.sqlite"));repos.push(repo);return {root,repo};}
afterEach(async()=>{repos.splice(0).forEach(r=>r.close());await Promise.all(roots.splice(0).map(r=>rm(r,{recursive:true,force:true})))});
const snapshot=(title:string,capturedAt="2026-01-01T00:00:00.000Z")=>({title,description:"desc",capturedAt,finalUrl:"https://example.com/final",byteLength:5});

describe("SqliteArchiveRepository public library",()=>{
  it("atomically claims only retryable failed archives for their owner", async () => {
    const { repo } = await fixture();
    const row = repo.createOrGet({ ownerId: "owner-1", originalUrl: "https://example.com/retry", normalizedUrl: "https://example.com/retry" }).archive;
    repo.markFailed(row.id, "timeout", "페이지 응답 시간이 초과되었습니다.");

    const claimed = repo.claimRetry("owner-1", row.id);
    expect(claimed).toMatchObject({ id: row.id, status: "pending", folderId: null, visibility: "private", tags: [] });
    expect(repo.claimRetry("owner-1", row.id)).toBeNull();
    expect(repo.findById(row.id)).toMatchObject({ status: "pending", failureCode: null, failureMessage: null });
  });

  it("does not claim non-retryable failures or another owner's archive", async () => {
    const { repo } = await fixture();
    const invalid = repo.createOrGet({ ownerId: "owner-1", originalUrl: "https://example.com/invalid", normalizedUrl: "https://example.com/invalid" }).archive;
    repo.markFailed(invalid.id, "invalid_url", "안전하게 접근할 수 없는 URL입니다.");
    expect(repo.claimRetry("owner-1", invalid.id)).toBeNull();

    const timeout = repo.createOrGet({ ownerId: "owner-1", originalUrl: "https://example.com/owner", normalizedUrl: "https://example.com/owner" }).archive;
    repo.markFailed(timeout.id, "timeout", "페이지 응답 시간이 초과되었습니다.");
    expect(repo.claimRetry("owner-2", timeout.id)).toBeNull();
    expect(repo.findById(timeout.id)).toMatchObject({ status: "failed", failureCode: "timeout" });
  });

  it("lists saved only and searches title, URL and body without raw FTS syntax",async()=>{const {repo}=await fixture();const saved=repo.createOrGet({originalUrl:"https://example.com/needle-url",normalizedUrl:"https://example.com/needle-url"}).archive;repo.markSaved(saved.id,snapshot("Needle title"),"hidden body token");repo.createOrGet({originalUrl:"https://example.com/pending",normalizedUrl:"https://example.com/pending"});expect(repo.listPublic({}).items.map(x=>x.id)).toEqual([saved.id]);expect(repo.listPublic({q:"needle"}).total).toBe(1);expect(repo.listPublic({q:"hidden token"}).total).toBe(1);expect(()=>repo.listPublic({q:'" OR * NOT ('})).not.toThrow();});
  it("merges tags for duplicate URLs and combines tag/search filters",async()=>{const {repo}=await fixture();const first=repo.createOrGet({originalUrl:"https://example.com/a",normalizedUrl:"https://example.com/a",tags:[{name:"News",slug:"news"}]}).archive;repo.createOrGet({originalUrl:"https://example.com/a",normalizedUrl:"https://example.com/a",tags:[{name:"Tech",slug:"tech"}]});repo.markSaved(first.id,snapshot("Searchable"),"body");expect(repo.findById(first.id)?.tags.map(t=>t.slug)).toEqual(["news","tech"]);expect(repo.listPublic({q:"searchable",tag:"tech"}).total).toBe(1);expect(repo.listPublic({tag:"missing"}).total).toBe(0);});
  it("uses stable captured ordering and bounded pages",async()=>{const {repo}=await fixture();for(let i=0;i<22;i++){const row=repo.createOrGet({originalUrl:`https://example.com/${i}`,normalizedUrl:`https://example.com/${i}`}).archive;repo.markSaved(row.id,snapshot(`Title ${i}`,new Date(2026,0,1,0,0,i).toISOString()));}const first=repo.listPublic({page:-1});expect(first.page).toBe(1);expect(first.items).toHaveLength(20);expect(first.pageCount).toBe(2);expect(first.items[0].title).toBe("Title 21");expect(repo.listPublic({page:2}).items).toHaveLength(2);});
  it("migrates idempotently and supports two connections",async()=>{const {root,repo}=await fixture();const second=new SqliteArchiveRepository(path.join(root,"db.sqlite"));repos.push(second);const row=repo.createOrGet({originalUrl:"https://example.com/a",normalizedUrl:"https://example.com/a"}).archive;second.markSaved(row.id,snapshot("Shared"),"multi connection");expect(repo.listPublic({q:"multi"}).total).toBe(1);});
  it("rolls back budget, saved state, tags and FTS together when finalization fails",async()=>{const {repo}=await fixture();const limits={windowMs:60_000,maxSubmissions:10,maxStoredBytes:10,reserveBytes:10,timeoutMs:1_000};const reservation=repo.reserveBudget(limits)!;expect(()=>reservation.finalizeSaved({archiveId:"missing",snapshot:snapshot("Must rollback"),indexText:"must-not-index",tags:[{name:"News",slug:"news"}],byteLength:10})).toThrow("Archive is not pending");reservation.release();expect(repo.listPublic({q:"must-not-index",tag:"news"}).total).toBe(0);expect(repo.reserveBudget(limits)).not.toBeNull();});
  it("releases a reservation when actual bytes exceed the final quota", async () => {
    const { repo } = await fixture();
    const limits = { windowMs: 60_000, maxSubmissions: 10, maxStoredBytes: 10, reserveBytes: 10, timeoutMs: 1_000 };
    const row = repo.createOrGet({ originalUrl: "https://example.com/too-large", normalizedUrl: "https://example.com/too-large" }).archive;
    const reservation = repo.reserveBudget(limits)!;

    expect(reservation.finalizeSaved({
      archiveId: row.id,
      snapshot: snapshot("Too large"),
      indexText: "not indexed",
      tags: [],
      byteLength: 11,
    })).toBeNull();
    expect(repo.reserveBudget(limits)).not.toBeNull();
  });
  it("treats malformed tag filters as an empty safe filter boundary",async()=>{const {repo}=await fixture();const row=repo.createOrGet({originalUrl:"https://example.com/a",normalizedUrl:"https://example.com/a",tags:[{name:"News",slug:"news"}]}).archive;repo.markSaved(row.id,snapshot("Saved"));expect(repo.listPublic({tag:"NEWS"}).total).toBe(1);expect(repo.listPublic({tag:"news' OR 1=1 --"}).total).toBe(1);});
});
describe("SqliteArchiveRepository schema upgrade", () => {
  it("adds stored_bytes to a v5 database without losing rows", async () => {
    const { root, repo } = await fixture();
    const row = repo.createOrGet({ originalUrl: "https://example.com/old", normalizedUrl: "https://example.com/old" }).archive;
    repo.markSaved(row.id, snapshot("Old"), "old body");
    repos.splice(repos.indexOf(repo), 1)[0].close();
    const { DatabaseSync } = await import("node:sqlite");
    const raw = new DatabaseSync(path.join(root, "db.sqlite"));
    raw.exec("ALTER TABLE archives DROP COLUMN stored_bytes; DROP TABLE archive_file_cleanups; PRAGMA user_version=5;");
    raw.close();

    const upgraded = new SqliteArchiveRepository(path.join(root, "db.sqlite"));
    repos.push(upgraded);
    expect(upgraded.findById(row.id)).toMatchObject({ status: "saved", storedBytes: null });
    expect(upgraded.listPublic({ q: "old" }).total).toBe(1);
    expect(upgraded.deleteArchive(row.id)).toBe(true);
    expect(upgraded.listPendingFileCleanups()).toEqual([row.id]);
  });

  it("upgrades a v6 database to v7 adding billing tables without losing rows", async () => {
    const { root, repo } = await fixture();
    repo.upsertUser({ id: "u-v6", email: "v6@example.com", name: "V6", avatarUrl: null, membershipRole: "member", membershipStatus: "active" });
    const folder = repo.createFolder("u-v6", "Saved");
    const row = repo.createOrGet({ ownerId: "u-v6", folderId: folder.id, originalUrl: "https://example.com/v6", normalizedUrl: "https://example.com/v6" }).archive;
    repo.markSaved(row.id, snapshot("V6"), "v6 body");
    repos.splice(repos.indexOf(repo), 1)[0].close();

    const { DatabaseSync } = await import("node:sqlite");
    const raw = new DatabaseSync(path.join(root, "db.sqlite"));
    raw.exec("DROP TABLE subscriptions; DROP TABLE billing_webhook_events; PRAGMA user_version=6;");
    raw.close();

    const upgraded = new SqliteArchiveRepository(path.join(root, "db.sqlite"));
    repos.push(upgraded);
    expect(upgraded.findById(row.id)).toMatchObject({ status: "saved", folderId: folder.id });
    expect(upgraded.listFolders("u-v6")).toHaveLength(1);
    expect(upgraded.getSubscription("u-v6")).toBeNull();
    expect(upgraded.recordWebhookEventIfNew("evt-v6-upgrade", "subscription.created")).toBe(true);

    const check = new DatabaseSync(path.join(root, "db.sqlite"));
    expect((check.prepare("PRAGMA user_version").get() as { user_version: number }).user_version).toBe(7);
    check.close();
  });
});

describe("SqliteArchiveRepository billing and usage", () => {
  const userInput = (id: string) => ({
    id,
    email: `${id}@example.com`,
    name: id,
    avatarUrl: null,
    membershipRole: "member",
    membershipStatus: "active",
  });

  it("upserts, reads, updates, and cascades delete on subscriptions", async () => {
    const { repo } = await fixture();
    repo.upsertUser(userInput("u-1"));
    expect(repo.getSubscription("u-1")).toBeNull();

    const created = repo.upsertSubscription({
      userId: "u-1",
      plan: "pro",
      billingInterval: "month",
      status: "active",
      polarCustomerId: "cus_1",
      polarSubscriptionId: "sub_1",
      polarProductId: "prod_monthly",
      currentPeriodEnd: "2026-07-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
      updatedAt: "2026-06-01T00:00:00.000Z",
    });
    expect(created).toEqual({
      userId: "u-1",
      plan: "pro",
      billingInterval: "month",
      status: "active",
      polarCustomerId: "cus_1",
      polarSubscriptionId: "sub_1",
      polarProductId: "prod_monthly",
      currentPeriodEnd: "2026-07-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
      updatedAt: "2026-06-01T00:00:00.000Z",
    });

    const canceled = repo.upsertSubscription({
      userId: "u-1",
      plan: "pro",
      billingInterval: "month",
      status: "canceled",
      polarCustomerId: "cus_1",
      polarSubscriptionId: "sub_1",
      polarProductId: "prod_monthly",
      currentPeriodEnd: "2026-07-01T00:00:00.000Z",
      cancelAtPeriodEnd: true,
      updatedAt: "2026-06-10T00:00:00.000Z",
    });
    expect(canceled).toMatchObject({ status: "canceled", cancelAtPeriodEnd: true, updatedAt: "2026-06-10T00:00:00.000Z" });
    expect(repo.getSubscription("u-1")).toEqual(canceled);

    repo.upsertUser(userInput("u-2"));
    expect(() =>
      repo.upsertSubscription({
        userId: "u-2",
        plan: "pro",
        status: "active",
        polarSubscriptionId: "sub_1",
      }),
    ).toThrow();

    repo.deleteUser("u-1");
    expect(repo.getSubscription("u-1")).toBeNull();
  });

  it("records webhook events idempotently", async () => {
    const { repo } = await fixture();
    expect(repo.recordWebhookEventIfNew("evt_1", "subscription.created")).toBe(true);
    expect(repo.recordWebhookEventIfNew("evt_1", "subscription.created")).toBe(false);
    expect(repo.recordWebhookEventIfNew("evt_1", "subscription.updated")).toBe(false);
    expect(repo.recordWebhookEventIfNew("evt_2", "subscription.updated")).toBe(true);
  });

  it("aggregates per-user archive count (excluding failed), stored_bytes, and folder count", async () => {
    const { repo } = await fixture();
    repo.upsertUser(userInput("u-1"));
    repo.upsertUser(userInput("u-2"));

    expect(repo.getUserUsage("u-1")).toEqual({ archiveCount: 0, storedBytes: 0, folderCount: 0 });

    repo.createFolder("u-1", "Work");
    repo.createFolder("u-1", "Reading");
    repo.createFolder("u-2", "Other");

    const saved1 = repo.createOrGet({ ownerId: "u-1", originalUrl: "https://example.com/1", normalizedUrl: "https://example.com/1" }).archive;
    const saved2 = repo.createOrGet({ ownerId: "u-1", originalUrl: "https://example.com/2", normalizedUrl: "https://example.com/2" }).archive;
    repo.createOrGet({ ownerId: "u-1", originalUrl: "https://example.com/pending", normalizedUrl: "https://example.com/pending" });
    const failed = repo.createOrGet({ ownerId: "u-1", originalUrl: "https://example.com/failed", normalizedUrl: "https://example.com/failed" }).archive;
    const otherSaved = repo.createOrGet({ ownerId: "u-2", originalUrl: "https://example.com/other", normalizedUrl: "https://example.com/other" }).archive;

    const limits = { windowMs: 60_000, maxSubmissions: 10, maxStoredBytes: 100_000, reserveBytes: 1_000, timeoutMs: 1_000 };
    const r1 = repo.reserveBudget(limits)!;
    expect(r1.finalizeSaved({ archiveId: saved1.id, snapshot: snapshot("One"), indexText: "one", tags: [], byteLength: 1_250 })).not.toBeNull();
    const r2 = repo.reserveBudget(limits)!;
    expect(r2.finalizeSaved({ archiveId: saved2.id, snapshot: snapshot("Two"), indexText: "two", tags: [], byteLength: 750 })).not.toBeNull();
    const rOther = repo.reserveBudget(limits)!;
    expect(rOther.finalizeSaved({ archiveId: otherSaved.id, snapshot: snapshot("Other"), indexText: "other", tags: [], byteLength: 9_999 })).not.toBeNull();
    repo.markFailed(failed.id, "timeout", "페이지 응답 시간이 초과되었습니다.");

    expect(repo.getUserUsage("u-1")).toEqual({
      archiveCount: 3, // saved1 + saved2 + pending (failed excluded)
      storedBytes: 2_000, // 1250 + 750 (pending stored_bytes is NULL -> 0)
      folderCount: 2,
    });
    expect(repo.getUserUsage("u-2")).toEqual({
      archiveCount: 1,
      storedBytes: 9_999,
      folderCount: 1,
    });
  });
});
