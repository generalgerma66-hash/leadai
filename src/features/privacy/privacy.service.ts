import "server-only";

import { assertPermission, requireScope, type Principal } from "@/lib/auth/guards";
import { recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { NotFoundError, UpstreamError } from "@/lib/errors";
import { createId } from "@/lib/utils/id";

import { CURRENT_CONSENT } from "@/features/leads/consent";
import { getLeadTables } from "@/features/leads/lead.repository";
import {
  getLeadDetails,
  updateLead,
  type LeadDetails,
} from "@/features/leads/lead-admin.service";
import { leadPatchSchema, type LeadPatchInput } from "@/features/leads/lead-admin.schema";
import type { LeadTables, LeadRow } from "@/features/leads/lead.types";

/**
 * Privacy operations for lead/customer enquiry data.
 *
 * Correction and consent withdrawal reuse the normal lead update path (with
 * its scope and audit behaviour). Deletion is an anonymising soft delete:
 * direct identifiers and free-text contact details are scrubbed and the row is
 * archived, while minimal non-PII evidence (status/reason/timestamps) remains
 * for audit and aggregate integrity.
 */

export interface PrivacyServiceDeps {
  tables?: LeadTables;
  audits?: AuditRepository;
  now?: () => number;
}

function resolveTables(deps: PrivacyServiceDeps): LeadTables {
  return deps.tables ?? getLeadTables();
}

function assertPrivacyManager(principal: Principal): void {
  assertPermission(principal, "privacy:manage");
}

function inScope(principal: Principal, lead: LeadRow): boolean {
  const scope = requireScope(principal);
  if (scope.kind === "all") return true;
  if (scope.kind === "assigned") return lead.assigned_to === principal.id;
  return false;
}

async function requireLead(
  principal: Principal,
  leadId: string,
  deps: PrivacyServiceDeps,
): Promise<LeadRow> {
  const tables = resolveTables(deps);
  let lead: LeadRow | undefined;
  if (tables.leads.findById) {
    lead = await tables.leads.findById(leadId);
  } else {
    lead = (await tables.leads.list()).find((item) => item.lead_id === leadId);
  }
  if (!lead || lead.archived_at || !inScope(principal, lead)) {
    throw new NotFoundError("Lead not found");
  }
  return lead;
}

/** Authorised access export for a data-principal request. */
export async function getLeadPrivacyExport(
  principal: Principal,
  leadId: string,
  deps: PrivacyServiceDeps = {},
): Promise<LeadDetails> {
  assertPrivacyManager(principal);
  assertPermission(principal, "leads:read");
  const details = await getLeadDetails(principal, leadId, {
    tables: deps.tables,
    audits: deps.audits,
    now: deps.now,
  });
  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action: "privacy.access_exported",
      entityType: "lead",
      entityId: leadId,
      summary: "Lead privacy access export downloaded",
    },
    { repository: deps.audits, now: deps.now },
  );
  return details;
}

/** Correction of inaccurate enquiry details (delegates to the audited lead update). */
export async function correctLeadDetails(
  principal: Principal,
  leadId: string,
  patch: LeadPatchInput,
  deps: PrivacyServiceDeps = {},
): Promise<LeadRow> {
  assertPrivacyManager(principal);
  return updateLead(principal, leadId, patch, {
    tables: deps.tables,
    audits: deps.audits,
    now: deps.now,
  });
}

/** Withdrawal of callback consent (delegates to the audited lead update). */
export async function withdrawLeadConsent(
  principal: Principal,
  leadId: string,
  deps: PrivacyServiceDeps = {},
): Promise<LeadRow> {
  assertPrivacyManager(principal);
  return updateLead(principal, leadId, leadPatchSchema.parse({ withdrawConsent: true }), {
    tables: deps.tables,
    audits: deps.audits,
    now: deps.now,
  });
}

/**
 * Anonymising deletion for an upheld deletion request. Direct identifiers are
 * removed, pending follow-ups are cancelled, consent withdrawal is recorded,
 * the row is archived, and the action is audited without storing old PII.
 */
export async function deleteLeadForPrivacy(
  principal: Principal,
  leadId: string,
  deps: PrivacyServiceDeps = {},
): Promise<{ leadId: string; anonymised: true }> {
  assertPrivacyManager(principal);
  const tables = resolveTables(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const lead = await requireLead(principal, leadId, deps);

  if (!tables.leads.updateById) {
    throw new UpstreamError("Lead updates are unavailable");
  }

  await tables.leads.updateById(lead.lead_id, {
    customer_name: "Deleted customer",
    mobile_number: "",
    city: "",
    state: "",
    product_interest: "",
    product_interest_id: "",
    message: "",
    landing_page: "",
    referrer: "",
    utm_source: "",
    utm_term: "",
    utm_content: "",
    medium: "",
    campaign: "",
    assigned_to: "",
    ip_hash: "",
    user_agent: "",
    consent: "FALSE",
    status: "not_interested",
    stage_key: "closed",
    lost_reason: "privacy_deletion",
    next_follow_up_at: undefined,
    archived_at: nowIso,
    updated_at: nowIso,
    updated_by: principal.id,
  });

  if (tables.followups.updateById) {
    const followups = await tables.followups.list();
    for (const followup of followups) {
      if (followup.lead_id === lead.lead_id && followup.status === "pending" && !followup.archived_at) {
        await tables.followups.updateById(followup.followup_id, {
          status: "cancelled",
          outcome: "privacy_deletion",
          completed_at: nowIso,
          updated_at: nowIso,
        });
      }
    }
  }

  const consentLogs = await tables.consentLogs.list();
  const latest = consentLogs
    .filter((log) => log.lead_id === lead.lead_id)
    .sort((a, b) => b.consent_timestamp.localeCompare(a.consent_timestamp))[0];
  if (latest && !latest.withdrawn_at && tables.consentLogs.updateById) {
    await tables.consentLogs.updateById(latest.consent_id, { withdrawn_at: nowIso });
  }
  await tables.consentLogs.append({
    consent_id: createId("CONS"),
    lead_id: lead.lead_id,
    consent_purpose: "deletion_request",
    consent_text_version: CURRENT_CONSENT.version,
    consent_timestamp: nowIso,
    source: "admin_privacy",
    withdrawn_at: nowIso,
  });

  await tables.activities.append({
    activity_id: createId("ACT"),
    lead_id: lead.lead_id,
    activity_type: "privacy_anonymised",
    direction: "internal",
    channel: "admin",
    outcome: "do_not_contact",
    description: "Enquiry anonymised following a deletion request",
    performed_by: principal.id,
    created_at: nowIso,
  });

  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action: "lead.privacy_deleted",
      entityType: "lead",
      entityId: lead.lead_id,
      summary: "Lead anonymised following a deletion request",
      changes: { anonymisedFields: ["customer_name", "mobile_number", "message", "city", "state"] },
    },
    { repository: deps.audits, now: deps.now },
  );

  return { leadId: lead.lead_id, anonymised: true };
}
