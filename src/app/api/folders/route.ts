import { NextResponse } from "next/server";
import { folderErrorForAction, validateFolderName } from "@/app/folder-form-state";
import { getArchiveService } from "@/lib/archive/service";
import { PlanLimitError } from "@/lib/archive/types";
import { requireApiSession } from "../_auth";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const folders = getArchiveService().listFolders(auth.identity.userId);
  return NextResponse.json({ folders });
}

export async function POST(request: Request) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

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
    const folder = getArchiveService().createFolder(auth.identity.userId, (rawName as string).trim());
    return NextResponse.json({ folder }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(
        { error: error.message, code: error.code, upgradeRequired: error.upgradeRequired },
        { status: 403 },
      );
    }
    const message = folderErrorForAction(error);
    const isDuplicate = error instanceof Error && error.message.includes("UNIQUE");
    return NextResponse.json({ error: message, code: isDuplicate ? "duplicate" : "create_failed" }, { status: isDuplicate ? 409 : 500 });
  }
}
