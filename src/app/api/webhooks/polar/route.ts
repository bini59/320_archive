import { NextResponse } from "next/server";
import { getArchiveService, type ArchiveService } from "@/lib/archive/service";
import { getSubscriptionSource, type Subscription } from "@/lib/billing/plans";
import {
  BillingConfigurationError,
  isBillingInterval,
  mapPolarSubscriptionStatus,
  PolarWebhookError,
  PolarWebhookUnknownTypeError,
  PolarWebhookVerificationError,
  resolveBillingIntervalFromProductId,
  resolvePolarConfig,
  validatePolarWebhook,
} from "@/lib/billing/polar";

function resolveTargetUserId(
  service: ArchiveService,
  externalCustomerId: string | null | undefined,
  polarCustomerId: string | null | undefined,
): string | null {
  if (externalCustomerId && service.findUser(externalCustomerId)) {
    return externalCustomerId;
  }
  if (polarCustomerId) {
    const existing = service.findSubscriptionByPolarCustomerId(polarCustomerId);
    if (existing) return existing.userId;
  }
  return null;
}

function isSameRevokedSubscription(
  existing: Subscription | null,
  polarSubscriptionId: string | null | undefined,
): boolean {
  return Boolean(
    existing &&
      existing.status === "revoked" &&
      polarSubscriptionId &&
      existing.polarSubscriptionId === polarSubscriptionId,
  );
}

function isManualSubscription(existing: Subscription | null): boolean {
  return getSubscriptionSource(existing) === "manual";
}

export async function POST(request: Request) {
  let config;
  try {
    config = resolvePolarConfig();
  } catch (error) {
    if (error instanceof BillingConfigurationError) {
      return NextResponse.json({ error: "Billing is not configured" }, { status: 503 });
    }
    throw error;
  }

  const rawBody = await request.text();
  const webhookId = request.headers.get("webhook-id") ?? "";
  const webhookTimestamp = request.headers.get("webhook-timestamp") ?? "";
  const webhookSignature = request.headers.get("webhook-signature") ?? "";

  let event;
  try {
    event = await validatePolarWebhook(
      rawBody,
      {
        "webhook-id": webhookId,
        "webhook-timestamp": webhookTimestamp,
        "webhook-signature": webhookSignature,
      },
      config.webhookSecret,
    );
  } catch (error) {
    if (error instanceof PolarWebhookVerificationError) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 403 });
    }
    if (error instanceof PolarWebhookUnknownTypeError) {
      return NextResponse.json({ received: true, ignored: true }, { status: 200 });
    }
    if (error instanceof PolarWebhookError) {
      return NextResponse.json({ error: "Invalid webhook payload" }, { status: 400 });
    }
    throw error;
  }

  const service = getArchiveService();
  const outcome = service.runWebhookTransaction(webhookId, event.type, () => {
    switch (event.type) {
      case "subscription.created":
      case "subscription.updated":
      case "subscription.active": {
        const sub = event.data;
        const userId = resolveTargetUserId(service, sub.customer?.external_id, sub.customer_id);
        if (!userId) {
          console.warn(`ignoring ${event.type}: no matching local user for customer ${sub.customer_id}`);
          return { ignored: true };
        }
        const existing = service.getSubscription(userId);
        if (event.type === "subscription.updated" && isSameRevokedSubscription(existing, sub.id)) {
          return { ignored: true };
        }
        const status = event.type === "subscription.active" ? "active" : mapPolarSubscriptionStatus(sub.status);
        if (
          isManualSubscription(existing) &&
          (Boolean(sub.ended_at) || (status !== "active" && status !== "trialing"))
        ) {
          return { ignored: true };
        }
        const billingInterval =
          resolveBillingIntervalFromProductId(sub.product_id, config) ??
          (isBillingInterval(sub.recurring_interval) ? sub.recurring_interval : null) ??
          existing?.billingInterval ??
          null;

        if (event.type === "subscription.updated" && sub.status === "canceled" && sub.ended_at) {
          service.upsertSubscription({
            userId,
            plan: "free",
            billingInterval,
            status: "revoked",
            polarCustomerId: sub.customer_id,
            polarSubscriptionId: sub.id,
            polarProductId: sub.product_id,
            currentPeriodEnd: sub.current_period_end ?? existing?.currentPeriodEnd ?? null,
            cancelAtPeriodEnd: false,
          });
          return { ignored: false };
        }

        service.upsertSubscription({
          userId,
          plan: "pro",
          billingInterval,
          status,
          polarCustomerId: sub.customer_id,
          polarSubscriptionId: sub.id,
          polarProductId: sub.product_id,
          currentPeriodEnd: sub.current_period_end ?? existing?.currentPeriodEnd ?? null,
          cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
        });
        return { ignored: false };
      }

      case "subscription.canceled": {
        const sub = event.data;
        const userId = resolveTargetUserId(service, sub.customer?.external_id, sub.customer_id);
        if (!userId) {
          console.warn(`ignoring subscription.canceled: no matching local user for customer ${sub.customer_id}`);
          return { ignored: true };
        }
        const existing = service.getSubscription(userId);
        if (isSameRevokedSubscription(existing, sub.id) || isManualSubscription(existing)) {
          return { ignored: true };
        }
        const billingInterval =
          resolveBillingIntervalFromProductId(sub.product_id, config) ??
          (isBillingInterval(sub.recurring_interval) ? sub.recurring_interval : null) ??
          existing?.billingInterval ??
          null;

        service.upsertSubscription({
          userId,
          plan: existing?.plan ?? "pro",
          billingInterval,
          status: "canceled",
          polarCustomerId: sub.customer_id,
          polarSubscriptionId: sub.id,
          polarProductId: sub.product_id,
          currentPeriodEnd: sub.current_period_end ?? existing?.currentPeriodEnd ?? null,
          cancelAtPeriodEnd: true,
        });
        return { ignored: false };
      }

      case "subscription.revoked": {
        const sub = event.data;
        const userId = resolveTargetUserId(service, sub.customer?.external_id, sub.customer_id);
        if (!userId) {
          console.warn(`ignoring subscription.revoked: no matching local user for customer ${sub.customer_id}`);
          return { ignored: true };
        }
        const existing = service.getSubscription(userId);
        if (isManualSubscription(existing)) {
          return { ignored: true };
        }
        const billingInterval =
          resolveBillingIntervalFromProductId(sub.product_id, config) ??
          (isBillingInterval(sub.recurring_interval) ? sub.recurring_interval : null) ??
          existing?.billingInterval ??
          null;

        service.upsertSubscription({
          userId,
          plan: "free",
          billingInterval,
          status: "revoked",
          polarCustomerId: sub.customer_id,
          polarSubscriptionId: sub.id,
          polarProductId: sub.product_id,
          currentPeriodEnd: sub.current_period_end ?? existing?.currentPeriodEnd ?? null,
          cancelAtPeriodEnd: false,
        });
        return { ignored: false };
      }

      case "order.paid": {
        const order = event.data;
        console.info("polar order paid", {
          orderId: order.id,
          customerId: order.customer_id,
          subscriptionId: order.subscription_id,
        });
        if (order.subscription_id && order.subscription) {
          const userId = resolveTargetUserId(service, order.customer?.external_id, order.customer_id);
          if (userId) {
            const existing = service.getSubscription(userId);
            const mappedStatus = mapPolarSubscriptionStatus(order.subscription.status);
            if (
              !isSameRevokedSubscription(existing, order.subscription_id) &&
              !(isManualSubscription(existing) && mappedStatus !== "active" && mappedStatus !== "trialing" && mappedStatus !== "none")
            ) {
              const productId = order.product_id ?? order.subscription.product_id;
              const billingInterval =
                resolveBillingIntervalFromProductId(productId, config) ??
                (isBillingInterval(order.subscription.recurring_interval)
                  ? order.subscription.recurring_interval
                  : null) ??
                existing?.billingInterval ??
                null;
              service.upsertSubscription({
                userId,
                plan: "pro",
                billingInterval,
                status: mappedStatus === "none" ? "active" : mappedStatus,
                polarCustomerId: order.customer_id,
                polarSubscriptionId: order.subscription_id,
                polarProductId: productId,
                currentPeriodEnd: order.subscription.current_period_end ?? existing?.currentPeriodEnd ?? null,
                cancelAtPeriodEnd: Boolean(order.subscription.cancel_at_period_end),
              });
            }
          }
        }
        return { ignored: false };
      }

      default:
        return { ignored: true };
    }
  });

  if (outcome.duplicate) {
    return NextResponse.json({ received: true, duplicate: true }, { status: 200 });
  }
  if (outcome.result.ignored) {
    return NextResponse.json({ received: true, ignored: true }, { status: 200 });
  }
  return NextResponse.json({ received: true }, { status: 200 });
}
