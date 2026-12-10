import { NextResponse } from "next/server";
import {
  AuthConfigurationError,
  AuthUnavailableError,
  currentAppOrigin,
  requireAuthenticatedSession,
  type AuthenticatedIdentity,
} from "@/lib/auth";
import {
  BillingConfigurationError,
  createPolarClient,
  isBillingInterval,
  resolvePolarConfig,
  resolvePolarProductId,
} from "@/lib/billing/polar";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
}

export async function GET(request: Request) {
  const interval = new URL(request.url).searchParams.get("interval");
  if (!isBillingInterval(interval)) {
    return jsonError("Invalid billing interval", 400);
  }

  let identity: AuthenticatedIdentity;
  try {
    identity = await requireAuthenticatedSession(`/api/billing/checkout?interval=${interval}`);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return jsonError("archive auth is not configured", 503);
    }
    if (error instanceof AuthUnavailableError) {
      return jsonError("authentication service unavailable", 503);
    }
    throw error;
  }

  try {
    const config = resolvePolarConfig();
    const productId = resolvePolarProductId(interval, config);
    const appOrigin = await currentAppOrigin();
    const polar = createPolarClient(config);

    const checkout = await polar.checkouts.create({
      products: [productId],
      external_customer_id: identity.userId,
      ...(identity.email ? { customer_email: identity.email } : {}),
      success_url: `${appOrigin}/settings?checkout=success&checkout_id={CHECKOUT_ID}`,
      return_url: `${appOrigin}/settings#billing`,
    });

    return NextResponse.redirect(checkout.url, {
      status: 302,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    if (error instanceof BillingConfigurationError) {
      return jsonError("Billing is not configured", 503);
    }
    if (error instanceof AuthUnavailableError) {
      return jsonError("App origin is unavailable", 503);
    }
    console.error(
      "polar checkout creation failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return jsonError("Failed to create checkout session", 502);
  }
}
