import {
  PLAN_LIMITS,
  getSubscriptionSource,
  type BillingInterval,
  type PlanId,
  type PlanLimits,
  type SubscriptionSource,
  type SubscriptionStatus,
  type UserEntitlement,
  type UserUsage,
} from "./plans";

export const BILLING_PRICING = Object.freeze({
  proMonthlyUsd: 6,
  proYearlyUsd: 58,
  yearlyDiscountPercent: Math.round((1 - 58 / (6 * 12)) * 100),
});

export function getLandingBillingParams() {
  return {
    monthlyPrice: BILLING_PRICING.proMonthlyUsd,
    yearlyPrice: BILLING_PRICING.proYearlyUsd,
    monthlyEquivalent: (BILLING_PRICING.proYearlyUsd / 12).toFixed(2),
    discountPercent: BILLING_PRICING.yearlyDiscountPercent,
    freeMaxArchives: PLAN_LIMITS.free.maxArchives ?? 0,
    freeMaxStorage: formatStorageBytes(PLAN_LIMITS.free.maxStorageBytes),
    freeMaxFolders: PLAN_LIMITS.free.maxFolders ?? 0,
    proMaxStorage: formatStorageBytes(PLAN_LIMITS.pro.maxStorageBytes),
  };
}

export const BILLING_SETTINGS_HREF = "/settings#billing";
export const PORTAL_HREF = "/api/billing/portal";

export function checkoutHref(interval: BillingInterval): string {
  return `/api/billing/checkout?interval=${interval}`;
}

export interface ClientSubscriptionSummary {
  plan: PlanId;
  source: SubscriptionSource;
  billingInterval: BillingInterval | null;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasPortalCustomer: boolean;
  updatedAt: string;
}

export interface ClientBillingState {
  plan: PlanId;
  subscription: ClientSubscriptionSummary | null;
  usage: UserUsage;
  limits: PlanLimits;
}

export function toClientBillingState(entitlement: UserEntitlement): ClientBillingState {
  return {
    plan: entitlement.plan,
    subscription: entitlement.subscription
      ? {
          plan: entitlement.subscription.plan,
          source: getSubscriptionSource(entitlement.subscription),
          billingInterval: entitlement.subscription.billingInterval,
          status: entitlement.subscription.status,
          currentPeriodEnd: entitlement.subscription.currentPeriodEnd,
          cancelAtPeriodEnd: entitlement.subscription.cancelAtPeriodEnd,
          hasPortalCustomer: Boolean(entitlement.subscription.polarCustomerId),
          updatedAt: entitlement.subscription.updatedAt,
        }
      : null,
    usage: { ...entitlement.usage },
    limits: { ...entitlement.limits },
  };
}

function trimTrailingZeros(value: string): string {
  return value.replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1");
}

export function formatStorageBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const KB = 1024;
  const MB = 1024 * 1024;
  const GB = 1024 * 1024 * 1024;

  if (safe < KB) return `${Math.round(safe)} B`;
  if (safe < MB) return `${trimTrailingZeros((safe / KB).toFixed(1))} KB`;
  if (safe < GB) return `${trimTrailingZeros((safe / MB).toFixed(1))} MB`;
  return `${trimTrailingZeros((safe / GB).toFixed(2))} GB`;
}

export function computeUsagePercent(used: number, max: number | null): number | null {
  if (max === null || max <= 0) return null;
  if (used <= 0) return 0;
  return Math.min(100, Math.round((used / max) * 100));
}

export type UsageLevel = "normal" | "warn" | "danger";

export function usageLevel(percent: number | null): UsageLevel {
  if (percent === null || percent < 80) return "normal";
  if (percent >= 100) return "danger";
  return "warn";
}

export function formatBillingDate(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null;
  const date = new Date(isoDate);
  if (Number.isNaN(date.valueOf())) return null;
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Seoul",
  }).format(date);
}

export interface PlanPresentation {
  plan: PlanId;
  source: SubscriptionSource;
  badgeLabel: string;
  isManual: boolean;
  isCanceling: boolean;
  isPastDue: boolean;
  hasPortalAccess: boolean;
  periodEndFormatted: string | null;
}

export function describePlan(state: Pick<ClientBillingState, "plan" | "subscription">): PlanPresentation {
  const sub = state.subscription;
  const source: SubscriptionSource = sub?.source ?? "none";
  const isManual = source === "manual";
  const periodEndFormatted = formatBillingDate(sub?.currentPeriodEnd);

  if (state.plan === "pro") {
    const intervalLabel =
      sub?.billingInterval === "month"
        ? "월간"
        : sub?.billingInterval === "year"
          ? "연간"
          : null;
    const badgeLabel = isManual
      ? "Pro · 수동"
      : intervalLabel
        ? `Pro · ${intervalLabel}`
        : "Pro";
    const isCanceling = !isManual && Boolean(sub && (sub.cancelAtPeriodEnd || sub.status === "canceled"));
    const isPastDue = !isManual && sub?.status === "past_due";
    const hasPortalAccess = Boolean(sub?.hasPortalCustomer || source === "polar");

    return {
      plan: "pro",
      source,
      badgeLabel,
      isManual,
      isCanceling,
      isPastDue,
      hasPortalAccess,
      periodEndFormatted,
    };
  }

  const isPastDue = sub?.status === "past_due";
  const hasPortalAccess = Boolean(sub?.hasPortalCustomer || (source === "polar" && isPastDue));

  return {
    plan: "free",
    source,
    badgeLabel: "Free",
    isManual: false,
    isCanceling: false,
    isPastDue,
    hasPortalAccess,
    periodEndFormatted,
  };
}
