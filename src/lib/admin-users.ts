import { getArchiveService, type ArchiveService } from "@/lib/archive/service";
import type { AdminUserRecord } from "@/lib/archive/types";
import {
  getSubscriptionSource,
  isActivePolarSubscription,
  resolveEffectivePlan,
  type BillingInterval,
  type PlanId,
  type SubscriptionSource,
  type SubscriptionStatus,
} from "@/lib/billing/plans";

export const ADMIN_USER_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_USER_MAX_PAGE_SIZE = 100;
export const ADMIN_USER_SEARCH_MAX_LENGTH = 200;

export const ADMIN_PLAN_FILTERS = ["all", "pro", "free"] as const;
export type AdminPlanFilter = (typeof ADMIN_PLAN_FILTERS)[number];

export interface AdminUserSummary {
  userId: string;
  email: string | null;
  name: string | null;
  avatarUrl: string | null;
  status: "active" | "disabled";
  membershipRole: string | null;
  membershipStatus: string | null;
  createdAt: string;
  updatedAt: string;
  archiveCount: number;
  storedBytes: number;
  folderCount: number;
  effectivePlan: PlanId;
  subscriptionSource: SubscriptionSource;
  subscriptionStatus: SubscriptionStatus;
  billingInterval: BillingInterval | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canManageManualSubscription: boolean;
}

export interface AdminUserListQuery {
  q?: string;
  plan?: AdminPlanFilter;
  page?: number;
  pageSize?: number;
}

export interface AdminUserListResult {
  items: AdminUserSummary[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

export type AdminSubscriptionErrorCode =
  | "invalid_input"
  | "user_not_found"
  | "polar_subscription_conflict";

export class AdminSubscriptionError extends Error {
  readonly code: AdminSubscriptionErrorCode;
  readonly status: 400 | 404 | 409;

  constructor(code: AdminSubscriptionErrorCode, message: string, status: 400 | 404 | 409) {
    super(message);
    this.name = "AdminSubscriptionError";
    this.code = code;
    this.status = status;
  }
}

export interface AdminUsersOptions {
  service?: ArchiveService;
  now?: Date | number;
}

const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/i;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  const probe = new Date(Date.UTC(year, month - 1, day));
  return probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
}

export function parseManualExpiresAt(expiresAt: unknown, now: Date | number = Date.now()): string | null {
  if (expiresAt === undefined || expiresAt === null || expiresAt === "") {
    return null;
  }
  if (typeof expiresAt !== "string") {
    throw new AdminSubscriptionError("invalid_input", "만료일 형식이 올바르지 않습니다.", 400);
  }
  const trimmed = expiresAt.trim();
  if (!trimmed) return null;

  const nowMs = now instanceof Date ? now.getTime() : now;
  let expiresMs: number;

  const dateOnlyMatch = ISO_DATE_ONLY.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new AdminSubscriptionError("invalid_input", "유효하지 않은 날짜입니다.", 400);
    }
    // Interpret date-only input as end of day in Asia/Seoul (UTC+9) to match UI display.
    expiresMs = Date.UTC(year, month - 1, day, 23, 59, 59, 999) - KST_OFFSET_MS;
  } else {
    const dateTimeMatch = ISO_DATETIME.exec(trimmed);
    if (!dateTimeMatch) {
      throw new AdminSubscriptionError("invalid_input", "만료일은 ISO 날짜(YYYY-MM-DD) 또는 날짜/시간 형식이어야 합니다.", 400);
    }
    const year = Number(dateTimeMatch[1]);
    const month = Number(dateTimeMatch[2]);
    const day = Number(dateTimeMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new AdminSubscriptionError("invalid_input", "유효하지 않은 날짜입니다.", 400);
    }
    expiresMs = Date.parse(trimmed);
    if (Number.isNaN(expiresMs)) {
      throw new AdminSubscriptionError("invalid_input", "유효하지 않은 만료일입니다.", 400);
    }
  }

  if (expiresMs <= nowMs) {
    throw new AdminSubscriptionError("invalid_input", "만료일은 현재 시각 이후여야 합니다.", 400);
  }

  return new Date(expiresMs).toISOString();
}

export function toAdminUserSummary(record: AdminUserRecord, now: Date | number = Date.now()): AdminUserSummary {
  const sub = record.subscription;
  const effectivePlan = resolveEffectivePlan(sub, now);
  const subscriptionSource = getSubscriptionSource(sub);
  const canManageManualSubscription = !isActivePolarSubscription(sub, now);

  return {
    userId: record.user.id,
    email: record.user.email,
    name: record.user.name,
    avatarUrl: record.user.avatarUrl,
    status: record.user.status,
    membershipRole: record.user.membershipRole,
    membershipStatus: record.user.membershipStatus,
    createdAt: record.user.createdAt,
    updatedAt: record.user.updatedAt,
    archiveCount: record.archiveCount,
    storedBytes: record.storedBytes,
    folderCount: record.folderCount,
    effectivePlan,
    subscriptionSource,
    subscriptionStatus: sub?.status ?? "none",
    billingInterval: sub?.billingInterval ?? null,
    currentPeriodEnd: sub?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
    canManageManualSubscription,
  };
}

export function listAdminUsers(
  query: AdminUserListQuery = {},
  options: AdminUsersOptions = {},
): AdminUserListResult {
  const service = options.service ?? getArchiveService();
  const now = options.now ?? Date.now();
  const q = (query.q ?? "").trim().slice(0, ADMIN_USER_SEARCH_MAX_LENGTH);
  const plan: AdminPlanFilter = ADMIN_PLAN_FILTERS.includes(query.plan as AdminPlanFilter)
    ? (query.plan as AdminPlanFilter)
    : "all";
  const pageSize = Number.isSafeInteger(query.pageSize)
    ? Math.min(ADMIN_USER_MAX_PAGE_SIZE, Math.max(1, query.pageSize!))
    : ADMIN_USER_DEFAULT_PAGE_SIZE;
  const requestedPage = Number.isSafeInteger(query.page) ? Math.max(1, query.page!) : 1;

  const records = service.listUsersWithStats({ q });
  const mapped = records.map((record) => toAdminUserSummary(record, now));
  const filtered = plan === "all" ? mapped : mapped.filter((item) => item.effectivePlan === plan);

  const total = filtered.length;
  const pageCount = total === 0 ? 0 : Math.ceil(total / pageSize);
  const page = pageCount === 0 ? 1 : Math.min(requestedPage, pageCount);
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return {
    items,
    total,
    page,
    pageSize,
    pageCount,
  };
}

export function grantManualProSubscription(
  userId: string,
  input: { expiresAt?: string | null } = {},
  options: AdminUsersOptions = {},
): AdminUserSummary {
  const service = options.service ?? getArchiveService();
  const now = options.now ?? Date.now();
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    throw new AdminSubscriptionError("invalid_input", "사용자 ID가 필요합니다.", 400);
  }

  const normalizedExpiresAt = parseManualExpiresAt(input.expiresAt, now);
  const user = service.findUser(cleanUserId);
  if (!user) {
    throw new AdminSubscriptionError("user_not_found", "사용자를 찾을 수 없습니다.", 404);
  }

  const existing = service.getSubscription(cleanUserId);
  if (isActivePolarSubscription(existing, now)) {
    throw new AdminSubscriptionError(
      "polar_subscription_conflict",
      "Polar 유료 구독이 활성 또는 유예 상태인 사용자에게는 수동 Pro 구독을 덮어쓸 수 없습니다.",
      409,
    );
  }

  service.upsertSubscription({
    userId: cleanUserId,
    plan: "pro",
    billingInterval: null,
    status: "active",
    polarCustomerId: existing?.polarCustomerId ?? null,
    polarSubscriptionId: null,
    polarProductId: null,
    currentPeriodEnd: normalizedExpiresAt,
    cancelAtPeriodEnd: false,
  });

  const updated = service.getUserWithStats(cleanUserId);
  if (!updated) {
    throw new AdminSubscriptionError("user_not_found", "사용자를 찾을 수 없습니다.", 404);
  }
  return toAdminUserSummary(updated, now);
}

export function revokeManualProSubscription(
  userId: string,
  options: AdminUsersOptions = {},
): AdminUserSummary {
  const service = options.service ?? getArchiveService();
  const now = options.now ?? Date.now();
  const cleanUserId = userId.trim();
  if (!cleanUserId) {
    throw new AdminSubscriptionError("invalid_input", "사용자 ID가 필요합니다.", 400);
  }

  const user = service.findUser(cleanUserId);
  if (!user) {
    throw new AdminSubscriptionError("user_not_found", "사용자를 찾을 수 없습니다.", 404);
  }

  const existing = service.getSubscription(cleanUserId);
  if (isActivePolarSubscription(existing, now)) {
    throw new AdminSubscriptionError(
      "polar_subscription_conflict",
      "Polar 유료 구독 중인 사용자는 수동으로 구독을 해제할 수 없습니다.",
      409,
    );
  }

  if (getSubscriptionSource(existing) === "manual") {
    service.upsertSubscription({
      userId: cleanUserId,
      plan: "free",
      billingInterval: null,
      status: "revoked",
      polarCustomerId: existing?.polarCustomerId ?? null,
      polarSubscriptionId: null,
      polarProductId: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
    });
  }

  const updated = service.getUserWithStats(cleanUserId);
  if (!updated) {
    throw new AdminSubscriptionError("user_not_found", "사용자를 찾을 수 없습니다.", 404);
  }
  return toAdminUserSummary(updated, now);
}
