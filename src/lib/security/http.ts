import "server-only";

import { tryGetServerEnv } from "@/config/env";
import { ForbiddenError } from "@/lib/errors";

/**
 * Same-origin checks for cookie-authenticated mutating route handlers.
 *
 * Server Actions get Next.js origin protection, but plain route handlers do
 * not. Authenticated mutations therefore require an Origin header matching the
 * request host (or the configured APP_URL behind a proxy) and reject explicit
 * cross-site fetch metadata.
 */

export function isSameOriginRequest(
  request: Request,
  options: { allowMissingOrigin?: boolean } = {},
): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") return false;

  const origin = request.headers.get("origin");
  if (!origin) return options.allowMissingOrigin ?? false;

  try {
    const parsed = new URL(origin);
    const requestUrl = new URL(request.url);
    if (parsed.host === requestUrl.host) return true;
    const configured = tryGetServerEnv()?.APP_URL;
    return Boolean(configured && parsed.origin === new URL(configured).origin);
  } catch {
    return false;
  }
}

export function assertSameOrigin(request: Request): void {
  if (!isSameOriginRequest(request)) {
    throw new ForbiddenError("Cross-origin request rejected");
  }
}

/** Reads a request body with a hard byte cap instead of buffering unbounded input. */
export async function readLimitedBytes(request: Request, maxBytes: number): Promise<Uint8Array | null> {
  const contentLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) return null;
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return concatBytes(chunks, total);
}

export async function readLimitedText(request: Request, maxBytes: number): Promise<string | null> {
  const bytes = await readLimitedBytes(request, maxBytes);
  return bytes === null ? null : new TextDecoder().decode(bytes);
}

function concatBytes(chunks: Uint8Array[], total: number): Uint8Array {
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}
