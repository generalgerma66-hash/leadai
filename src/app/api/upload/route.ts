import { saveMedia } from "@/features/media/media.service";
import { resolvePrincipal } from "@/lib/auth/principal";
import { toErrorResponse } from "@/lib/errors";
import { logger } from "@/lib/logging";
import { enforceRateLimit } from "@/lib/rate-limit";
import { assertSameOrigin, readLimitedBytes } from "@/lib/security/http";
import { createId } from "@/lib/utils/id";

/**
 * POST /api/upload
 *
 * Multipart upload (`file` + `folder`). Requires an authenticated user with the
 * `media:write` permission. Validates type/size, writes to Tigris and records
 * the object key in the `Media` worksheet.
 */

const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024 + MULTIPART_OVERHEAD_BYTES;

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function POST(request: Request) {
  const requestId = createId("REQ");

  try {
    assertSameOrigin(request);
    const principal = await resolvePrincipal(request);
    enforceRateLimit(`upload:user:${principal.id}`, 60, 60_000);

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return json({ ok: false, message: "Expected a multipart form upload." }, 415);
    }

    const rawContentLength = request.headers.get("content-length");
    const contentLength = rawContentLength === null ? Number.NaN : Number(rawContentLength);
    if (Number.isFinite(contentLength) && contentLength > MAX_UPLOAD_BYTES) {
      return json({ ok: false, message: "File is too large." }, 413);
    }

    const bodyBytes = await readLimitedBytes(request, MAX_UPLOAD_BYTES);
    if (bodyBytes === null) {
      return json({ ok: false, message: "File is too large." }, 413);
    }
    const uploadRequest = new Request(request.url, {
      method: "POST",
      headers: { "content-type": contentType },
      body: new Uint8Array(bodyBytes),
    });
    const form = await uploadRequest.formData();
    const file = form.get("file");
    const folder = form.get("folder");

    if (!(file instanceof File) || typeof folder !== "string" || folder.length === 0) {
      return json({ ok: false, message: "A file and folder are required." }, 400);
    }

    const media = await saveMedia(principal, { file, folder });
    return json({ ok: true, media }, 201);
  } catch (error) {
    const mapped = toErrorResponse(error);
    if (mapped.status >= 500) {
      logger.error("Upload failed", {
        requestId,
        status: mapped.status,
        code: mapped.body.error.code,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return json({ ok: false, message: mapped.body.error.message }, mapped.status);
  }
}
