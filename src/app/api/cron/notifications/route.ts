import { timingSafeEqual } from "node:crypto";

import { tryGetServerEnv } from "@/config/env";
import { processPendingNotifications } from "@/features/notifications/notification-dispatcher.service";
import { logger } from "@/lib/logging";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createId } from "@/lib/utils/id";

/**
 * POST /api/cron/notifications
 *
 * Scheduler entry point for the lead-notification outbox. Requires
 * `Authorization: Bearer $CRON_SECRET` (compared in constant time). Configure
 * the host scheduler to call this every few minutes.
 */

function isAuthorized(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const providedBuffer = Buffer.from(header);
  const expectedBuffer = Buffer.from(expected);
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
}

export async function POST(request: Request) {
  const requestId = createId("REQ");
  try {
    const env = tryGetServerEnv();
    if (!env) {
      return Response.json({ ok: false, message: "Server is not configured." }, { status: 503 });
    }
    if (!isAuthorized(request, env.CRON_SECRET)) {
      return Response.json({ ok: false, message: "Unauthorized." }, { status: 401 });
    }
    enforceRateLimit("cron:notifications", 30, 60_000);

    const url = new URL(request.url);
    const rawLimit = Number(url.searchParams.get("limit") ?? "25");
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.trunc(rawLimit))) : 25;
    const result = await processPendingNotifications({ limit });
    return Response.json(
      { ok: true, requestId, ...result },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    logger.error("Notification dispatch failed", {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return Response.json({ ok: false, message: "Notification dispatch failed." }, { status: 500 });
  }
}
