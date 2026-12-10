import { NextResponse } from "next/server";
import { folderErrorForAction, validateFolderName } from "@/app/folder-form-state";
import { getArchiveService } from "@/lib/archive/service";
import { requireApiSession } from "../../_auth";

type RouteContext = { params: Promise<{ folderId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { folderId } = await params;
  const service = getArchiveService();
  const folder = service.listFolders(auth.identity.userId).find((item) => item.id === folderId);
  if (!folder) {
    return NextResponse.json({ error: "폴더를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  const archives = service.listOwned(auth.identity.userId, folderId);
  return NextResponse.json({ folder, archives });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { folderId } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청 본문입니다.", code: "invalid_json" }, { status: 400 });
  }

  const rawName = typeof body === "object" && body !== null && "name" in body ? (body as { name?: unknown }).name : null;
  const validationError = validateFolderName(typeof rawName === "string" ? rawName : null);
  if (validationError) {
    return NextResponse.json({ error: validationError, code: "validation" }, { status: 400 });
  }

  try {
    const folder = getArchiveService().renameFolder(auth.identity.userId, folderId, (rawName as string).trim());
    if (!folder) {
      return NextResponse.json({ error: "폴더를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ folder });
  } catch (error) {
    const message = folderErrorForAction(error);
    const isDuplicate = error instanceof Error && error.message.includes("UNIQUE");
    return NextResponse.json({ error: message, code: isDuplicate ? "duplicate" : "rename_failed" }, { status: isDuplicate ? 409 : 500 });
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { folderId } = await params;
  const deleted = getArchiveService().deleteFolder(auth.identity.userId, folderId);
  if (!deleted) {
    return NextResponse.json({ error: "폴더를 찾을 수 없습니다.", code: "not_found" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: folderId });
}
