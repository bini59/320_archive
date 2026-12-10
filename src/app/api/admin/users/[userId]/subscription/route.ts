import { NextResponse } from "next/server";
import { ADMIN_NO_STORE_HEADERS, requireAdmin } from "@/lib/admin";
import {
  AdminSubscriptionError,
  grantManualProSubscription,
  revokeManualProSubscription,
} from "@/lib/admin-users";

type RouteContext = { params: Promise<{ userId: string }> };

function errorResponse(error: unknown): NextResponse {
  if (error instanceof AdminSubscriptionError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status, headers: ADMIN_NO_STORE_HEADERS },
    );
  }
  throw error;
}

export async function PUT(request: Request, { params }: RouteContext) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { userId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "요청 본문이 올바른 JSON 형식이 아닙니다.", code: "invalid_input" },
      { status: 400, headers: ADMIN_NO_STORE_HEADERS },
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "요청 본문이 올바르지 않습니다.", code: "invalid_input" },
      { status: 400, headers: ADMIN_NO_STORE_HEADERS },
    );
  }

  const record = body as Record<string, unknown>;
  if (record.plan !== "pro") {
    return NextResponse.json(
      { error: "plan은 'pro'만 지정할 수 있습니다.", code: "invalid_input" },
      { status: 400, headers: ADMIN_NO_STORE_HEADERS },
    );
  }
  if (record.expiresAt !== undefined && record.expiresAt !== null && typeof record.expiresAt !== "string") {
    return NextResponse.json(
      { error: "expiresAt은 ISO 날짜/시간 문자열 또는 null이어야 합니다.", code: "invalid_input" },
      { status: 400, headers: ADMIN_NO_STORE_HEADERS },
    );
  }

  try {
    const user = grantManualProSubscription(userId, {
      expiresAt: (record.expiresAt as string | null | undefined) ?? null,
    });
    return NextResponse.json({ user }, { headers: ADMIN_NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { userId } = await params;

  try {
    const user = revokeManualProSubscription(userId);
    return NextResponse.json({ user }, { headers: ADMIN_NO_STORE_HEADERS });
  } catch (error) {
    return errorResponse(error);
  }
}
