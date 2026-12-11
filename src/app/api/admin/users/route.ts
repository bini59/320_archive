import { NextResponse } from "next/server";
import { ADMIN_NO_STORE_HEADERS, requireAdmin } from "@/lib/admin";
import {
  ADMIN_PLAN_FILTERS,
  ADMIN_USER_DEFAULT_PAGE_SIZE,
  ADMIN_USER_MAX_PAGE_SIZE,
  listAdminUsers,
  type AdminPlanFilter,
} from "@/lib/admin-users";

function parsePositiveInt(raw: string | null, fallback: number): number | null {
  if (raw === null || raw.trim() === "") return fallback;
  if (!/^\d+$/.test(raw.trim())) return null;
  const parsed = Number(raw.trim());
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const rawPlan = searchParams.get("plan")?.trim() ?? "";
  if (rawPlan && !(ADMIN_PLAN_FILTERS as readonly string[]).includes(rawPlan)) {
    return NextResponse.json(
      { error: "플랜 필터는 all, pro, free 중 하나여야 합니다.", code: "invalid_input" },
      { status: 400, headers: ADMIN_NO_STORE_HEADERS },
    );
  }
  const plan = (rawPlan || "all") as AdminPlanFilter;

  const page = parsePositiveInt(searchParams.get("page"), 1);
  const rawPageSize = parsePositiveInt(searchParams.get("pageSize"), ADMIN_USER_DEFAULT_PAGE_SIZE);
  if (page === null || rawPageSize === null) {
    return NextResponse.json(
      { error: "page와 pageSize는 1 이상의 정수여야 합니다.", code: "invalid_input" },
      { status: 400, headers: ADMIN_NO_STORE_HEADERS },
    );
  }
  const pageSize = Math.min(ADMIN_USER_MAX_PAGE_SIZE, rawPageSize);

  const result = listAdminUsers({ q, plan, page, pageSize });
  return NextResponse.json(result, { headers: ADMIN_NO_STORE_HEADERS });
}
