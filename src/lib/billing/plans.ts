export const PLAN_IDS = ["free", "pro"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const BILLING_INTERVALS = ["month", "year"] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

export const SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "canceled",
  "revoked",
  "incomplete",
  "none",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const SUBSCRIPTION_SOURCES = ["polar", "manual", "none"] as const;
export type SubscriptionSource = (typeof SUBSCRIPTION_SOURCES)[number];

export interface PlanLimits {
  maxArchives: number | null;
  maxStorageBytes: number;
  maxFolders: number | null;
  renderedCaptureEnabled: boolean;
  maxAssetTotalBytes: number;
  rateLimitPerWindow: number;
}

export const PLAN_LIMITS: Readonly<Record<PlanId, Readonly<PlanLimits>>> = Object.freeze({
  free: Object.freeze({
    maxArchives: 30,
    maxStorageBytes: 200 * 1024 * 1024,
    maxFolders: 3,
    renderedCaptureEnabled: false,
    maxAssetTotalBytes: 10 * 1024 * 1024,
    rateLimitPerWindow: 5,
  }),
  pro: Object.freeze({
    maxArchives: null,
    maxStorageBytes: 5 * 1024 * 1024 * 1024,
    maxFolders: null,
    renderedCaptureEnabled: true,
    maxAssetTotalBytes: 50 * 1024 * 1024,
    rateLimitPerWindow: 30,
  }),
});

export interface Subscription {
  userId: string;
  plan: PlanId;
  billingInterval: BillingInterval | null;
  status: SubscriptionStatus;
  polarCustomerId: string | null;
  polarSubscriptionId: string | null;
  polarProductId: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  updatedAt: string;
}

export interface UpsertSubscriptionInput {
  userId: string;
  plan: PlanId;
  billingInterval?: BillingInterval | null;
  status: SubscriptionStatus;
  polarCustomerId?: string | null;
  polarSubscriptionId?: string | null;
  polarProductId?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
  updatedAt?: string;
}

export interface UserUsage {
  archiveCount: number;
  storedBytes: number;
  folderCount: number;
}

export interface UserEntitlement {
  plan: PlanId;
  subscription: Subscription | null;
  usage: UserUsage;
  limits: Readonly<PlanLimits>;
}

export function getPlanLimits(plan: PlanId): Readonly<PlanLimits> {
  return PLAN_LIMITS[plan];
}

export function getSubscriptionSource(
  subscription: Pick<Subscription, "polarSubscriptionId" | "plan" | "status"> | null | undefined,
): SubscriptionSource {
  if (!subscription) return "none";
  if (subscription.polarSubscriptionId) return "polar";
  if (subscription.plan === "pro" && subscription.status !== "none" && subscription.status !== "revoked") {
    return "manual";
  }
  return "none";
}

export function resolveEffectivePlan(
  subscription: (Pick<Subscription, "status" | "currentPeriodEnd"> & { plan?: PlanId }) | null | undefined,
  now: Date | number = Date.now(),
): PlanId {
  if (!subscription) return "free";
  if (subscription.plan === "free") return "free";

  const nowMs = now instanceof Date ? now.getTime() : now;

  if (subscription.status === "active" || subscription.status === "trialing") {
    if (subscription.currentPeriodEnd) {
      const periodEndMs = Date.parse(subscription.currentPeriodEnd);
      if (Number.isNaN(periodEndMs) || periodEndMs <= nowMs) {
        return "free";
      }
    }
    return "pro";
  }

  if (subscription.status === "canceled" && subscription.currentPeriodEnd) {
    const periodEndMs = Date.parse(subscription.currentPeriodEnd);
    if (!Number.isNaN(periodEndMs) && periodEndMs > nowMs) {
      return "pro";
    }
  }

  return "free";
}

export function isActivePolarSubscription(
  subscription: Pick<Subscription, "polarSubscriptionId" | "plan" | "status" | "currentPeriodEnd"> | null | undefined,
  now: Date | number = Date.now(),
): boolean {
  if (!subscription?.polarSubscriptionId) return false;
  if (subscription.status === "past_due") return true;
  return resolveEffectivePlan(subscription, now) === "pro";
}
