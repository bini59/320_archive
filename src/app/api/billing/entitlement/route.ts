import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  AuthConfigurationError,
  AuthUnavailableError,
  verifySession,
  type AuthenticatedIdentity,
} from "@/lib/auth";
import { getArchiveService } from "@/lib/archive/service";
import { toClientBillingState } from "@/lib/billing/presentation";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;

export async function GET() {
  let identity: AuthenticatedIdentity | null;
  try {
    const sid = (await cookies()).get("sid")?.value;
    identity = await verifySession(sid);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return NextResponse.json({ error: "archive auth is not configured" }, { status: 503, headers: NO_STORE_HEADERS });
    }
    if (error instanceof AuthUnavailableError) {
      return NextResponse.json({ error: "authentication service unavailable" }, { status: 503, headers: NO_STORE_HEADERS });
    }
    throw error;
  }

  if (!identity || identity.membership?.status !== "active") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const entitlement = getArchiveService().getUserEntitlement(identity.userId);
  return NextResponse.json(toClientBillingState(entitlement), { headers: NO_STORE_HEADERS });
}
