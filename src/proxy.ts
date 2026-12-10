import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { extractRouteLocale, isProtectedAppPath, LOCALE_HEADER } from "@/i18n/config";
import {
  AuthConfigurationError,
  AuthUnavailableError,
  isE2eAuthBypass,
  loginUrl,
  verifySession,
} from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const requestHeaders = new Headers(request.headers);
  const routeLocale = extractRouteLocale(pathname);
  if (routeLocale) {
    requestHeaders.set(LOCALE_HEADER, routeLocale);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }
  requestHeaders.delete(LOCALE_HEADER);

  if (!isProtectedAppPath(pathname)) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (isE2eAuthBypass()) return NextResponse.next({ request: { headers: requestHeaders } });

  const sid = request.cookies.get("sid")?.value;
  try {
    const identity = await verifySession(sid);
    if (identity?.membership?.status === "active") {
      return NextResponse.next({ request: { headers: requestHeaders } });
    }

    const appOrigin = process.env.APP_ORIGIN?.trim().replace(/\/$/, "") || new URL(request.url).origin;
    const response = NextResponse.redirect(loginUrl(`${appOrigin}${pathname}${search}`));
    if (sid) response.cookies.delete({ name: "sid", path: "/" });
    return response;
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return NextResponse.json({ error: "archive auth is not configured" }, { status: 503 });
    }
    if (error instanceof AuthUnavailableError) {
      return NextResponse.json({ error: "authentication service unavailable" }, { status: 503 });
    }
    throw error;
  }
}

export const config = {
  matcher: [
    "/app",
    "/app/:path*",
    "/en",
    "/en/:path*",
    "/ko",
    "/ko/:path*",
    "/ja",
    "/ja/:path*",
    "/zh",
    "/zh/:path*",
  ],
};
