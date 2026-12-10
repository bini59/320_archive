import { NextResponse } from "next/server";
import { getArchiveService } from "@/lib/archive/service";
import { requireApiSession } from "../../_auth";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "아카이브를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  const archive = getArchiveService().findOwnedById(auth.identity.userId, id);
  if (!archive) {
    return NextResponse.json({ error: "아카이브를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  return NextResponse.json({ archive });
}
