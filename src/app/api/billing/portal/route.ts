import { NextResponse } from "next/server";
import {
  AuthConfigurationError,
  AuthUnavailableError,
  currentAppOrigin,
  requireAuthenticatedSession,
  type AuthenticatedIdentity,
} from "@/lib/auth";
import { getArchiveService } from "@/lib/archive/service";
import {
  BillingConfigurationError,
  createPolarClient,
  isPolarNotFoundError,
  resolvePolarConfig,
} from "@/lib/billing/polar";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
}

export async function GET() {
  let identity: AuthenticatedIdentity;
  try {
    identity = await requireAuthenticatedSession("/api/billing/portal");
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
    const polar = createPolarClient(config);
    const subscription = getArchiveService().getSubscription(identity.userId);
    let polarCustomerId = subscription?.polarCustomerId ?? null;

    if (!polarCustomerId) {
      try {
        const customer = await polar.customers.getExternal(identity.userId);
        polarCustomerId = customer.id;
      } catch (error) {
        if (isPolarNotFoundError(error)) {
          return jsonError("No billing customer found", 404);
        }
        throw error;
      }
    }

    const appOrigin = await currentAppOrigin();
    const session = await polar.customerSessions.create({
      customer_id: polarCustomerId,
      return_url: `${appOrigin}/app/settings`,
    });

    return NextResponse.redirect(session.customer_portal_url, {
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
      "polar customer portal session failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return jsonError("Failed to create customer portal session", 502);
  }
}
