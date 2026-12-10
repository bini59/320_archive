import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  AuthConfigurationError,
  AuthUnavailableError,
  verifySession,
  type AuthenticatedIdentity,
} from "@/lib/auth";

export type ApiAuthResult =
  | { ok: true; identity: AuthenticatedIdentity }
  | { ok: false; response: NextResponse };

export async function requireApiSession(): Promise<ApiAuthResult> {
  try {
    const sid = (await cookies()).get("sid")?.value;
    const identity = await verifySession(sid);
    if (!identity || identity.membership?.status !== "active") {
      return {
        ok: false,
        response: NextResponse.json({ error: "인증이 필요합니다.", code: "unauthorized" }, { status: 401 }),
      };
    }
    return { ok: true, identity };
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return {
        ok: false,
        response: NextResponse.json({ error: "인증 설정이 완료되지 않았습니다.", code: "auth_unconfigured" }, { status: 503 }),
      };
    }
    if (error instanceof AuthUnavailableError) {
      return {
        ok: false,
        response: NextResponse.json({ error: "인증 서비스를 사용할 수 없습니다.", code: "auth_unavailable" }, { status: 503 }),
      };
    }
    throw error;
  }
}

export async function getOptionalApiSession(): Promise<AuthenticatedIdentity | null> {
  try {
    const sid = (await cookies()).get("sid")?.value;
    const identity = await verifySession(sid);
    return identity?.membership?.status === "active" ? identity : null;
  } catch {
    return null;
  }
}
