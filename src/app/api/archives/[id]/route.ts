import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getArchiveService } from "@/lib/archive/service";
import { getOptionalApiSession, requireApiSession } from "../../_auth";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "아카이브를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  const service = getArchiveService();
  const identity = await getOptionalApiSession();
  const archive = identity
    ? (service.findOwnedById(identity.userId, id) ?? service.findPublicById(id))
    : service.findPublicById(id);

  if (!archive) {
    return NextResponse.json({ error: "아카이브를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  return NextResponse.json({ archive });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "아카이브를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청 본문입니다.", code: "invalid_json" }, { status: 400 });
  }

  const visibility =
    typeof body === "object" && body !== null && "visibility" in body
      ? (body as { visibility?: unknown }).visibility
      : null;

  if (visibility !== "public" && visibility !== "private") {
    return NextResponse.json({ error: "공개 범위는 public 또는 private여야 합니다.", code: "validation" }, { status: 400 });
  }

  const updated = getArchiveService().setVisibility(auth.identity.userId, id, visibility);
  if (!updated) {
    return NextResponse.json({ error: "아카이브를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  revalidateTag("public-archives", "max");
  return NextResponse.json({ id, visibility });
}
