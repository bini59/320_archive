import { PolarClientError } from "@polar-sh/sdk";
import { createPolar, webhooks, type Environment, type Polar } from "@polar-sh/sdk/2026-10";
import { BILLING_INTERVALS, type BillingInterval, type SubscriptionStatus } from "./plans";

export type PolarEnvironment = Environment;

export interface PolarConfig {
  accessToken: string;
  webhookSecret: string;
  environment: PolarEnvironment;
  proMonthlyProductId: string;
  proYearlyProductId: string;
}

export class BillingConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BillingConfigurationError";
  }
}

export const PolarWebhookError = webhooks.PolarWebhookError;
export const PolarWebhookVerificationError = webhooks.PolarWebhookVerificationError;
export const PolarWebhookUnknownTypeError = webhooks.PolarWebhookUnknownTypeError;

const POLAR_ENVIRONMENTS: readonly PolarEnvironment[] = ["sandbox", "production"];

function readNonEmpty(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function resolvePolarConfig(env: Record<string, string | undefined> = process.env): PolarConfig {
  const missing: string[] = [];

  const accessToken = readNonEmpty(env.POLAR_ACCESS_TOKEN);
  if (!accessToken) missing.push("POLAR_ACCESS_TOKEN");

  const webhookSecret = readNonEmpty(env.POLAR_WEBHOOK_SECRET);
  if (!webhookSecret) missing.push("POLAR_WEBHOOK_SECRET");

  const proMonthlyProductId = readNonEmpty(env.POLAR_PRO_MONTHLY_PRODUCT_ID);
  if (!proMonthlyProductId) missing.push("POLAR_PRO_MONTHLY_PRODUCT_ID");

  const proYearlyProductId = readNonEmpty(env.POLAR_PRO_YEARLY_PRODUCT_ID);
  if (!proYearlyProductId) missing.push("POLAR_PRO_YEARLY_PRODUCT_ID");

  const rawEnvironment = readNonEmpty(env.POLAR_ENVIRONMENT) ?? "sandbox";
  if (!POLAR_ENVIRONMENTS.includes(rawEnvironment as PolarEnvironment)) {
    throw new BillingConfigurationError(
      `Invalid POLAR_ENVIRONMENT: expected one of ${POLAR_ENVIRONMENTS.join(", ")}`,
    );
  }

  if (missing.length > 0) {
    throw new BillingConfigurationError(
      `Polar billing is not configured (missing ${missing.join(", ")})`,
    );
  }

  return {
    accessToken: accessToken!,
    webhookSecret: webhookSecret!,
    environment: rawEnvironment as PolarEnvironment,
    proMonthlyProductId: proMonthlyProductId!,
    proYearlyProductId: proYearlyProductId!,
  };
}

export function isBillingInterval(value: unknown): value is BillingInterval {
  return typeof value === "string" && (BILLING_INTERVALS as readonly string[]).includes(value);
}

export function resolvePolarProductId(
  interval: BillingInterval,
  config: Pick<PolarConfig, "proMonthlyProductId" | "proYearlyProductId"> = resolvePolarConfig(),
): string {
  switch (interval) {
    case "month":
      return config.proMonthlyProductId;
    case "year":
      return config.proYearlyProductId;
    default: {
      const exhaustive: never = interval;
      throw new Error(`Unsupported billing interval: ${String(exhaustive)}`);
    }
  }
}

export function resolveBillingIntervalFromProductId(
  productId: string | null | undefined,
  config: Partial<Pick<PolarConfig, "proMonthlyProductId" | "proYearlyProductId">>,
): BillingInterval | null {
  if (!productId) return null;
  if (config.proMonthlyProductId && productId === config.proMonthlyProductId) return "month";
  if (config.proYearlyProductId && productId === config.proYearlyProductId) return "year";
  return null;
}

export function mapPolarSubscriptionStatus(status: string): SubscriptionStatus {
  switch (status) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "paused":
      return "canceled";
    case "incomplete":
    case "incomplete_expired":
    case "trial_ended":
      return "incomplete";
    default:
      return "none";
  }
}

export function createPolarClient(config: Pick<PolarConfig, "accessToken" | "environment"> = resolvePolarConfig()): Polar {
  return createPolar({
    accessToken: config.accessToken,
    environment: config.environment,
    eventQueue: null,
  });
}

export async function validatePolarWebhook(
  body: string | Uint8Array,
  headers: Record<string, string>,
  secret: string = resolvePolarConfig().webhookSecret,
) {
  return webhooks.validateEvent(body, headers, secret);
}

export async function cancelPolarSubscription(
  polarSubscriptionId: string,
  client?: Polar,
): Promise<void> {
  const polar = client ?? createPolarClient();
  await polar.subscriptions.revoke(polarSubscriptionId);
}

export function isPolarNotFoundError(error: unknown): boolean {
  return error instanceof PolarClientError && error.statusCode === 404;
}
