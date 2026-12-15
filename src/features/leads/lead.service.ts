import "server-only";

import { createHash } from "node:crypto";

import { getServerEnv, type ServerEnv } from "@/config/env";
import { logger } from "@/lib/logging";
import { createId } from "@/lib/utils/id";

import { CURRENT_CONSENT } from "./consent";
import { getLeadTables } from "./lead.repository";
import {
  createOutboxLeadNotificationAdapter,
  type LeadCreatedNotification,
  type LeadNotificationAdapter,
} from "./notifications";
import type { LeadSubmissionInput } from "./lead.schema";
import type {
  LeadActivityRow,
  LeadRequestContext,
  LeadRow,
  LeadSubmissionResult,
  LeadTables,
  SubmissionKeyRow,
} from "./lead.types";

/**
 * Lead capture service.
 *
 * - Idempotent by client `submissionId` (best-effort without transactions).
 * - Repeat enquiries inside the duplicate window attach an activity to the
 *   existing lead and never reveal that the number already exists.
 * - New enquiries append a lead, an idempotency key and a notification outbox
 *   row. Notification failure never loses the lead.
 */

export interface LeadServiceDeps {
  tables?: LeadTables;
  env?: ServerEnv;
  now?: () => number;
  notifier?: LeadNotificationAdapter;
}

const SUBMISSION_KEY_TTL_MS = 7 * 24 * 60 * 60 * 1_000;

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function truncate(value: string | undefined, max: number): string | undefined {
  if (!value) return undefined;
  return value.length > max ? value.slice(0, max) : value;
}

function requestHash(input: LeadSubmissionInput): string {
  return sha256(
    JSON.stringify({
      submissionId: input.submissionId,
      name: input.name,
      mobile: input.mobile,
      consent: input.consent,
      message: input.message ?? "",
    }),
  );
}

async function findSubmissionKey(
  tables: LeadTables,
  submissionId: string,
): Promise<SubmissionKeyRow | undefined> {
  const keys = await tables.submissionKeys.list();
  return keys.find((key) => key.key === submissionId && key.scope === "lead");
}

async function findRecentLead(
  tables: LeadTables,
  mobile: string,
  nowMs: number,
  windowMs: number,
): Promise<LeadRow | undefined> {
  const leads = await tables.leads.list();
  const threshold = nowMs - windowMs;
  return leads.find((lead) => {
    if (lead.mobile_number !== mobile) return false;
    if (lead.archived_at) return false;
    const createdAt = Date.parse(lead.created_at);
    return Number.isFinite(createdAt) && createdAt >= threshold;
  });
}

async function appendSubmissionKey(
  tables: LeadTables,
  submissionId: string,
  leadId: string,
  hash: string,
  nowMs: number,
): Promise<void> {
  await tables.submissionKeys.append({
    id: createId("SUB"),
    key: submissionId,
    scope: "lead",
    lead_id: leadId,
    request_hash: hash,
    created_at: new Date(nowMs).toISOString(),
    expires_at: new Date(nowMs + SUBMISSION_KEY_TTL_MS).toISOString(),
  });
}

async function appendConsentLog(
  tables: LeadTables,
  leadId: string,
  nowIso: string,
  source: string,
): Promise<void> {
  await tables.consentLogs.append({
    consent_id: createId("CONS"),
    lead_id: leadId,
    consent_purpose: "callback",
    consent_text_version: CURRENT_CONSENT.version,
    consent_timestamp: nowIso,
    source,
  });
}

async function createCallbackTask(
  tables: LeadTables,
  leadId: string,
  nowIso: string,
): Promise<void> {
  try {
    await tables.followups.append({
      followup_id: createId("FUP"),
      lead_id: leadId,
      assigned_to: "",
      channel: "phone",
      priority: "normal",
      due_date: nowIso,
      reminder_type: "callback",
      status: "pending",
      notes: "Callback requested from public form",
      created_at: nowIso,
      created_by: "public_form",
      updated_at: nowIso,
      updated_by: "public_form",
      version: 1,
    });
  } catch (error) {
    logger.error("Failed to create callback task", {
      leadId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function appendSystemActivity(
  tables: LeadTables,
  leadId: string,
  activityType: string,
  description: string,
  nowIso: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  await tables.activities.append({
    activity_id: createId("ACT"),
    lead_id: leadId,
    activity_type: activityType,
    direction: "inbound",
    channel: "web_form",
    description,
    metadata_json: JSON.stringify(metadata),
    performed_by: "system",
    created_at: nowIso,
  } satisfies LeadActivityRow);
}

async function notifyLeadCreated(
  notifier: LeadNotificationAdapter,
  event: LeadCreatedNotification,
): Promise<void> {
  try {
    await notifier.notifyLeadCreated(event);
  } catch (error) {
    logger.error("Lead notification adapter failed", {
      leadId: event.leadId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function submitLead(
  input: LeadSubmissionInput,
  context: LeadRequestContext,
  deps: LeadServiceDeps = {},
): Promise<LeadSubmissionResult> {
  const env = deps.env ?? getServerEnv();
  const tables = deps.tables ?? getLeadTables();
  const nowMs = context.now ?? deps.now?.() ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const notifier =
    deps.notifier ?? createOutboxLeadNotificationAdapter(tables, env.NOTIFY_TO_SALES);

  const existingKey = await findSubmissionKey(tables, input.submissionId);
  if (existingKey) {
    return { outcome: "duplicate_submission", leadId: existingKey.lead_id || undefined };
  }

  const windowMs = env.LEAD_DUPLICATE_WINDOW_HOURS * 60 * 60 * 1_000;
  const existingLead = await findRecentLead(tables, input.mobile, nowMs, windowMs);
  const hash = requestHash(input);
  const ipHash = context.ip ? sha256(`${env.SESSION_SECRET}:${context.ip}`).slice(0, 32) : undefined;

  if (existingLead) {
    await appendConsentLog(tables, existingLead.lead_id, nowIso, "public_form");

    if (existingLead.consent !== "TRUE") {
      await tables.leads.updateById?.(existingLead.lead_id, {
        consent: "TRUE",
        consent_timestamp: nowIso,
        consent_version: CURRENT_CONSENT.version,
        stage_key: "new",
        status: "callback_pending",
        updated_at: nowIso,
        updated_by: "public_form",
      });
    }

    await appendSystemActivity(
      tables,
      existingLead.lead_id,
      "system",
      "Repeat callback request received",
      nowIso,
      {
        landingPage: input.landingPage || "/",
        source: "organic_search",
        medium: input.utmMedium,
        campaign: input.utmCampaign,
        requestId: context.requestId,
      },
    );

    await appendSubmissionKey(tables, input.submissionId, existingLead.lead_id, hash, nowMs);
    return { outcome: "repeat_enquiry", leadId: existingLead.lead_id };
  }

  const leadId = createId("LEAD");
  const lead: LeadRow = {
    lead_id: leadId,
    submission_id: input.submissionId,
    customer_name: input.name,
    mobile_number: input.mobile,
    city: input.city,
    state: input.state,
    enquiry_type: "callback",
    source: "organic_search",
    medium: input.utmMedium,
    campaign: input.utmCampaign,
    landing_page: input.landingPage || "/",
    referrer: truncate(input.referrer || context.referrer, 300),
    utm_source: input.utmSource,
    utm_term: input.utmTerm,
    utm_content: input.utmContent,
    consent: "TRUE",
    consent_timestamp: nowIso,
    consent_version: CURRENT_CONSENT.version,
    message: input.message,
    stage_key: "new",
    status: "callback_pending",
    priority: "normal",
    ip_hash: ipHash,
    user_agent: truncate(context.userAgent, 300),
    form_duration_ms: input.elapsedMs,
    request_id: context.requestId,
    created_at: nowIso,
    updated_at: nowIso,
    created_by: "public_form",
    updated_by: "public_form",
    version: 1,
  };

  await appendConsentLog(tables, leadId, nowIso, "public_form");
  await tables.leads.append(lead);
  await appendSubmissionKey(tables, input.submissionId, lead.lead_id, hash, nowMs);

  try {
    await appendSystemActivity(
      tables,
      lead.lead_id,
      "callback_requested",
      "Callback requested from public form",
      nowIso,
      {
        landingPage: lead.landing_page,
        source: lead.source,
        medium: lead.medium,
        campaign: lead.campaign,
        requestId: context.requestId,
      },
    );
  } catch (error) {
    logger.error("Failed to record callback-request activity", {
      leadId: lead.lead_id,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  await createCallbackTask(tables, lead.lead_id, nowIso);
  await notifyLeadCreated(notifier, {
    leadId: lead.lead_id,
    nowIso,
    source: lead.source,
    medium: lead.medium,
    campaign: lead.campaign,
    landingPage: lead.landing_page,
  });

  return { outcome: "created", leadId: lead.lead_id };
}
