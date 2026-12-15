import "server-only";

import { tryGetServerEnv, type ServerEnv } from "@/config/env";
import { recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { sendEmailWithResend, type SendEmail } from "@/lib/email/resend";
import { logger } from "@/lib/logging";

import { getLeadTables } from "@/features/leads/lead.repository";
import type { LeadTables, NotificationRow } from "@/features/leads/lead.types";

/**
 * Notification outbox dispatcher.
 *
 * Lead submission only enqueues rows (never blocks enquiry capture). This
 * dispatcher is invoked by the cron-secret-protected route and attempts Resend
 * delivery for due pending/failed email rows with bounded retries. Payloads
 * intentionally contain only a lead ID and public attribution fields.
 */

export interface NotificationDispatcherDeps {
  tables?: LeadTables;
  audits?: AuditRepository;
  sendEmail?: SendEmail;
  env?: ServerEnv | null;
  now?: () => number;
}

export interface NotificationDispatchResult {
  attempted: number;
  sent: number;
  failed: number;
  dead: number;
  skipped: number;
}

interface NotificationPayload {
  leadId?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  landingPage?: string;
}

const MAX_ATTEMPTS = 3;

function parsePayload(row: NotificationRow): NotificationPayload {
  try {
    const parsed = JSON.parse(row.payload_json || "{}") as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as NotificationPayload) : {};
  } catch {
    return {};
  }
}

function isDue(row: NotificationRow, nowMs: number): boolean {
  if (row.channel !== "email") return false;
  if (row.status !== "pending" && row.status !== "failed") return false;
  if (Number(row.attempts ?? 0) >= MAX_ATTEMPTS) return false;
  const scheduled = Date.parse(row.scheduled_for ?? "");
  return !Number.isFinite(scheduled) || scheduled <= nowMs;
}

function backoffIso(nowMs: number, attempts: number): string {
  const minutes = Math.min(60, 5 * 2 ** Math.max(0, attempts - 1));
  return new Date(nowMs + minutes * 60_000).toISOString();
}

export async function processPendingNotifications(
  options: { limit?: number } = {},
  deps: NotificationDispatcherDeps = {},
): Promise<NotificationDispatchResult> {
  const tables = deps.tables ?? getLeadTables();
  const sendEmail = deps.sendEmail ?? sendEmailWithResend;
  const env = deps.env === undefined ? tryGetServerEnv() : deps.env;
  const now = deps.now ?? Date.now;
  const nowMs = now();
  const limit = Math.min(100, Math.max(1, Math.trunc(options.limit ?? 25)));

  const rows = (await tables.notifications.list())
    .filter((row) => isDue(row, nowMs))
    .sort((a, b) => (a.scheduled_for ?? "").localeCompare(b.scheduled_for ?? ""))
    .slice(0, limit);

  const result: NotificationDispatchResult = { attempted: 0, sent: 0, failed: 0, dead: 0, skipped: 0 };
  const baseUrl = env?.APP_URL.replace(/\/+$/, "") ?? "";

  for (const row of rows) {
    if (!tables.notifications.updateById || !row.recipient?.trim()) {
      result.skipped += 1;
      continue;
    }
    result.attempted += 1;
    const payload = parsePayload(row);
    const subject = row.subject?.trim() || "New callback request";
    const leadLine = payload.leadId ? `Lead ID: ${payload.leadId}` : "A new callback request was submitted.";
    const text = [
      "A new HearLead AI callback request needs attention.",
      leadLine,
      payload.landingPage ? `Landing page: ${payload.landingPage}` : undefined,
      baseUrl ? `Open admin: ${baseUrl}/admin/leads` : "Open the admin leads list to review it.",
      "Customer contact details are available only inside the authorised admin.",
    ]
      .filter(Boolean)
      .join("\n");

    const attempts = Number(row.attempts ?? 0) + 1;
    const delivered = await sendEmail({ to: row.recipient, subject, text });
    const nowIso = new Date(now()).toISOString();

    if (delivered) {
      await tables.notifications.updateById(row.notification_id, {
        status: "sent",
        attempts,
        sent_at: nowIso,
        scheduled_for: nowIso,
        updated_at: nowIso,
      });
      result.sent += 1;
    } else if (attempts >= MAX_ATTEMPTS) {
      await tables.notifications.updateById(row.notification_id, {
        status: "dead",
        attempts,
        scheduled_for: nowIso,
        updated_at: nowIso,
      });
      result.dead += 1;
      logger.warn("Notification marked dead after delivery failures", {
        notificationId: row.notification_id,
        attempts,
      });
    } else {
      await tables.notifications.updateById(row.notification_id, {
        status: "failed",
        attempts,
        scheduled_for: backoffIso(now(), attempts),
        updated_at: nowIso,
      });
      result.failed += 1;
    }
  }

  if (result.attempted > 0) {
    await recordAuditEvent(
      {
        actorId: "system",
        actorRole: "super_admin",
        action: "notifications.dispatched",
        entityType: "notification_outbox",
        summary: `Notification dispatch: ${result.sent} sent, ${result.failed} failed, ${result.dead} dead`,
        changes: { ...result },
      },
      { repository: deps.audits, now },
    );
  }
  return result;
}
