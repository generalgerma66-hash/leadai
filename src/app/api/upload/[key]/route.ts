import { deleteMedia, getMediaDownload } from "@/features/media/media.service";
import { resolvePrincipal } from "@/lib/auth/principal";
import { toErrorResponse } from "@/lib/errors";
import { logger } from "@/lib/logging";
import { assertSameOrigin } from "@/lib/security/http";
import { createId } from "@/lib/utils/id";

/**
 * /api/upload/[key]
 *
 * `key` is the media record id (`MED_…`). GET returns a public URL or a
 * short-lived signed URL (private documents); DELETE removes the object and
 * archives the metadata. Both require an active session with `media:read` /
 * `media:write` respectively.
 */

interface RouteContext {
  params: Promise<{ key: string }>;
}

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

async function resolveId(context: RouteContext): Promise<string> {
  const { key } = await context.params;
  try {
    return decodeURIComponent(key);
  } catch {
    return key;
  }
}

export async function GET(request: Request, context: RouteContext) {
  const requestId = createId("REQ");
  try {
    const mediaId = await resolveId(context);
    const principal = await resolvePrincipal(request);
    const download = await getMediaDownload(principal, mediaId);
    return json({ ok: true, ...download });
  } catch (error) {
    const mapped = toErrorResponse(error);
    if (mapped.status >= 500) {
      logger.error("Media download failed", {
        requestId,
        status: mapped.status,
        code: mapped.body.error.code,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return json({ ok: false, message: mapped.body.error.message }, mapped.status);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const requestId = createId("REQ");
  try {
    assertSameOrigin(request);
    const mediaId = await resolveId(context);
    const principal = await resolvePrincipal(request);
    const result = await deleteMedia(principal, mediaId);
    return json({ ok: true, ...result });
  } catch (error) {
    const mapped = toErrorResponse(error);
    if (mapped.status >= 500) {
      logger.error("Media delete failed", {
        requestId,
        status: mapped.status,
        code: mapped.body.error.code,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return json({ ok: false, message: mapped.body.error.message }, mapped.status);
  }
}
