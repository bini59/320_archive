import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { NextResponse } from "next/server";
import {
  AuthConfigurationError,
  AuthUnavailableError,
  currentAppOrigin,
  loginUrl,
  verifySession,
  type AuthenticatedIdentity,
} from "@/lib/auth";

export const ADMIN_NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export class AdminAuthorizationError extends Error {
  constructor() {
    super("관리 권한이 필요합니다.");
    this.name = "AdminAuthorizationError";
  }
}

export type AdminApiAuthResult =
  | { ok: true; identity: AuthenticatedIdentity }
  | { ok: false; response: NextResponse };

export function isAdminIdentity(identity: AuthenticatedIdentity | null | undefined): identity is AuthenticatedIdentity {
  return Boolean(identity && identity.membership?.status === "active" && identity.membership?.role === "admin");
}

export async function isArchiveAdmin(): Promise<boolean> {
  try {
    const sid = (await cookies()).get("sid")?.value;
    const identity = await verifySession(sid);
    return isAdminIdentity(identity);
  } catch {
    return false;
  }
}

export async function requireArchiveAdmin(): Promise<void> {
  if (!(await isArchiveAdmin())) throw new AdminAuthorizationError();
}

export async function requireAdminPage(returnToPath = "/admin"): Promise<AuthenticatedIdentity> {
  const sid = (await cookies()).get("sid")?.value;
  const identity = await verifySession(sid);
  if (!identity) {
    const safePath = returnToPath.startsWith("/") && !returnToPath.startsWith("//") ? returnToPath : "/admin";
    redirect(loginUrl(`${await currentAppOrigin()}${safePath}`).toString());
  }
  if (!isAdminIdentity(identity)) {
    notFound();
  }
  return identity;
}

export async function requireAdmin(): Promise<AdminApiAuthResult> {
  try {
    const sid = (await cookies()).get("sid")?.value;
    const identity = await verifySession(sid);
    if (!identity) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "인증이 필요합니다.", code: "unauthorized" },
          { status: 401, headers: ADMIN_NO_STORE_HEADERS },
        ),
      };
    }
    if (!isAdminIdentity(identity)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "관리 권한이 필요합니다.", code: "forbidden" },
          { status: 403, headers: ADMIN_NO_STORE_HEADERS },
        ),
      };
    }
    return { ok: true, identity };
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "인증 설정이 완료되지 않았습니다.", code: "auth_unconfigured" },
          { status: 503, headers: ADMIN_NO_STORE_HEADERS },
        ),
      };
    }
    if (error instanceof AuthUnavailableError) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "인증 서비스를 사용할 수 없습니다.", code: "auth_unavailable" },
          { status: 503, headers: ADMIN_NO_STORE_HEADERS },
        ),
      };
    }
    throw error;
  }
}
