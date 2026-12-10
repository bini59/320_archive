import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { parseArchiveSearchParams } from "@/app/(app)/archives/query";
import { captureFailurePresentation, formErrorForCaptureFailure } from "@/app/archive-form-state";
import { getArchiveService } from "@/lib/archive/service";
import { PlanLimitError } from "@/lib/archive/types";
import { TagValidationError } from "@/lib/archive/tags";
import { ArchiveUrlError } from "@/lib/archive/url";
import { requireApiSession } from "../_auth";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = parseArchiveSearchParams({
    q: searchParams.get("q") ?? undefined,
    tag: searchParams.get("tag") ?? undefined,
    page: searchParams.get("page") ?? undefined,
  });

  const result = getArchiveService().listPublic(query);
  return NextResponse.json(result);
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

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "잘못된 요청 본문입니다.", code: "invalid_json" }, { status: 400 });
  }

  const { url, tags = "", folderId, visibility } = body as Record<string, unknown>;
  if (typeof folderId !== "string" || !folderId) {
    return NextResponse.json({ error: "아카이브를 보관할 폴더를 선택해 주세요.", code: "folder_required" }, { status: 400 });
  }
  const service = getArchiveService();
  if (!service.listFolders(auth.identity.userId).some((folder) => folder.id === folderId)) {
    return NextResponse.json({ error: "선택한 폴더를 찾을 수 없습니다.", code: "folder_not_found" }, { status: 404 });
  }
  if (typeof url !== "string" || url.trim() === "") {
    return NextResponse.json({ error: "보관할 URL을 입력해 주세요.", code: "url_required" }, { status: 400 });
  }
  if (typeof tags !== "string") {
    return NextResponse.json({ error: "태그는 문자열이어야 합니다.", code: "invalid_tags" }, { status: 400 });
  }

  const resolvedVisibility = visibility === "public" ? "public" : "private";

  try {
    const result = await service.create(url.trim(), tags, auth.identity.userId, folderId, resolvedVisibility);
    if (resolvedVisibility === "public") revalidateTag("public-archives", "max");
    if (result.archive.failureCode) {
      const formError = formErrorForCaptureFailure(result.archive.failureCode);
      const presentation = captureFailurePresentation(result.archive.failureCode);
      return NextResponse.json(
        {
          archive: result.archive,
          created: result.created,
          error: formError?.error ?? "페이지를 저장하지 못했습니다.",
          code: result.archive.failureCode,
          errorKind: presentation.kind,
          retryable: presentation.retryable,
        },
        { status: 422 },
      );
    }
    return NextResponse.json(result, { status: result.created ? 201 : 200 });
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(
        { error: error.message, code: error.code, upgradeRequired: error.upgradeRequired },
        { status: 403 },
      );
    }
    if (error instanceof ArchiveUrlError) {
      return NextResponse.json({ error: error.message, code: "invalid_url" }, { status: 400 });
    }
    if (error instanceof TagValidationError) {
      return NextResponse.json({ error: error.message, code: "invalid_tags" }, { status: 400 });
    }
    throw error;
  }
}
