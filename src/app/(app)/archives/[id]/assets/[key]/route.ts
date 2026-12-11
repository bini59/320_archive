import { connection } from "next/server";
import { ADMIN_COOKIE, verifyAdminToken } from "@/lib/admin";
import { AuthConfigurationError, AuthUnavailableError, verifySession } from "@/lib/auth";

import { getArchiveService } from "@/lib/archive/service";
import { SnapshotContentNotFoundError } from "@/lib/archive/types";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ASSET_KEY_PATTERN = /^[a-f0-9]{64}\.(?:jpg|png|gif|webp|avif|pdf|txt|css|woff|woff2|ttf|otf|eot)$/;

function unauthorized(): Response {
  return new Response("Unauthorized", {
    status: 401,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function unavailable(): Response {
  return new Response("Not found", {
    status: 404,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string; key: string }> }) {
  const { id, key } = await params;
  if (!UUID_PATTERN.test(id) || !ASSET_KEY_PATTERN.test(key)) return unavailable();

  await connection();
  try {
    const cookieHeader = request.headers.get("cookie");
    const sid = cookieHeader?.match(/(?:^|;\s*)sid=([^;]+)/)?.[1];
    const adminToken = cookieHeader?.match(new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE}=([^;]+)`))?.[1];
    const admin = verifyAdminToken(adminToken);
    let identity = null;
    try {
      identity = await verifySession(sid);
    } catch (error) {
      if (error instanceof AuthConfigurationError || error instanceof AuthUnavailableError) {
        if (!admin) {
          return new Response("Service unavailable", {
            status: 503,
            headers: { "Cache-Control": "private, no-store", "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
          });
        }
      } else {
        throw error;
      }
    }
    const ownerId = identity?.membership?.status === "active" ? identity.userId : undefined;
    if (!ownerId && !admin) return unauthorized();
    const service = getArchiveService();
    let result = ownerId ? await service.findOwnedAsset(ownerId, id, key) : null;
    if (!result && admin) {
      const archive = service.findById(id);
      result = archive ? await service.findOwnedAsset(archive.ownerId, id, key) : null;
    }
    if (!result) return unavailable();

    const { asset, bytes } = result.stored;
    const attachment = asset.mimeType === "application/pdf" || asset.mimeType === "text/plain";
    const extension = asset.mimeType === "application/pdf" ? "pdf" : "txt";
    return new Response(new Blob([new Uint8Array(bytes)]), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": asset.mimeType,
        "Content-Length": String(asset.byteLength),
        "Content-Disposition": attachment ? `attachment; filename="archived-asset.${extension}"` : "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof SnapshotContentNotFoundError) return unavailable();
    throw error;
  }
}
