import "server-only";

import { assertPermission, requireScope, type Principal } from "@/lib/auth/guards";
import { recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { NotFoundError, UpstreamError } from "@/lib/errors";
import { logger } from "@/lib/logging";
import { createId } from "@/lib/utils/id";
import { normalizeIndianMobile } from "@/lib/utils/phone";

import type { AppointmentRow } from "@/lib/google-sheets/appointments";

import { getLeadTables } from "./lead.repository";
import type {
  ConsentLogRow,
  FollowupRow,
  LeadActivityRow,
  LeadPriority,
  LeadRow,
  LeadStatus,
  LeadTables,
} from "./lead.types";
import type {
  LeadActivityCreateInput,
  LeadListQuery,
  LeadPatchInput,
} from "./lead-admin.schema";

export interface LeadAdminDeps {
  tables?: LeadTables;
  audits?: AuditRepository;
  now?: () => number;
}

export interface LeadListResult {
  items: LeadRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface LeadDetails {
  lead: LeadRow;
  activities: LeadActivityRow[];
  consentLogs: ConsentLogRow[];
  followups: FollowupRow[];
  appointments: AppointmentRow[];
}

function resolveTables(deps: LeadAdminDeps): LeadTables {
  return deps.tables ?? getLeadTables();
}

function isVisibleLead(lead: LeadRow): boolean {
  return !lead.archived_at;
}

function isLeadInScope(principal: Principal, lead: LeadRow): boolean {
  const scope = requireScope(principal);
  if (scope.kind === "all") return true;
  if (scope.kind === "assigned") return lead.assigned_to === principal.id;
  return false;
}

function assertLeadInScope(principal: Principal, lead: LeadRow): void {
  if (!isLeadInScope(principal, lead)) {
    throw new NotFoundError("Lead not found");
  }
}

async function findLead(tables: LeadTables, leadId: string): Promise<LeadRow | undefined> {
  if (tables.leads.findById) {
    const lead = await tables.leads.findById(leadId);
    return lead && isVisibleLead(lead) ? lead : undefined;
  }
  const leads = await tables.leads.list();
  const lead = leads.find((item) => item.lead_id === leadId);
  return lead && isVisibleLead(lead) ? lead : undefined;
}

async function requireLead(
  tables: LeadTables,
  principal: Principal,
  leadId: string,
): Promise<LeadRow> {
  const lead = await findLead(tables, leadId);
  if (!lead) throw new NotFoundError("Lead not found");
  assertLeadInScope(principal, lead);
  return lead;
}

function timestamp(value: string | undefined): number {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function matchesSearch(lead: LeadRow, q: string | undefined): boolean {
  if (!q) return true;
  const query = q.trim().toLowerCase();
  if (!query) return true;

  const mobileQuery = normalizeIndianMobile(q) ?? q.replace(/\D/g, "");
  const mobileMatches =
    mobileQuery.length >= 3 &&
    (lead.mobile_number === mobileQuery || lead.mobile_number.includes(mobileQuery));

  return (
    mobileMatches ||
    [lead.lead_id, lead.customer_name, lead.city ?? "", lead.state ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(query)
  );
}

function dateKey(value: string | undefined): string {
  return (value ?? "").slice(0, 10);
}

function normaliseFilter(value: string | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function filterVisibleLeads(
  principal: Principal,
  leads: LeadRow[],
  query: LeadListQuery,
): LeadRow[] {
  const stateFilter = normaliseFilter(query.state);
  const cityFilter = normaliseFilter(query.city);

  return leads
    .filter(isVisibleLead)
    .filter((lead) => isLeadInScope(principal, lead))
    .filter((lead) => (query.status ? lead.status === query.status : true))
    .filter((lead) => (query.stageKey ? lead.stage_key === query.stageKey : true))
    .filter((lead) => (query.priority ? lead.priority === query.priority : true))
    .filter((lead) => (query.assignedTo ? lead.assigned_to === query.assignedTo : true))
    .filter((lead) => (query.source ? lead.source === query.source : true))
    .filter((lead) =>
      stateFilter ? normaliseFilter(lead.state) === stateFilter : true,
    )
    .filter((lead) => (cityFilter ? normaliseFilter(lead.city) === cityFilter : true))
    .filter((lead) => {
      if (!query.dateFrom && !query.dateTo) return true;
      const created = dateKey(lead.created_at);
      if (query.dateFrom && created < query.dateFrom) return false;
      if (query.dateTo && created > query.dateTo) return false;
      return true;
    })
    .filter((lead) => matchesSearch(lead, query.q))
    .sort((a, b) => timestamp(b.created_at) - timestamp(a.created_at));
}

function stageForStatus(status: LeadStatus): string {
  switch (status) {
    case "consultation_scheduled":
      return "consultation";
    case "product_demonstration":
      return "demo";
    case "not_interested":
    case "invalid_number":
      return "closed";
    default:
      return status;
  }
}

async function updateLeadRow(
  tables: LeadTables,
  leadId: string,
  patch: Partial<LeadRow>,
  expectedVersion?: number,
): Promise<LeadRow> {
  if (!tables.leads.updateById) {
    throw new UpstreamError("Lead updates are unavailable");
  }
  return tables.leads.updateById(leadId, patch, { expectedVersion });
}

async function markConsentWithdrawn(
  tables: LeadTables,
  lead: LeadRow,
  nowIso: string,
): Promise<void> {
  try {
    const logs = await tables.consentLogs.list();
    const latest = logs
      .filter((log) => log.lead_id === lead.lead_id)
      .sort((a, b) => timestamp(b.consent_timestamp) - timestamp(a.consent_timestamp))[0];
    if (latest && !latest.withdrawn_at && tables.consentLogs.updateById) {
      await tables.consentLogs.updateById(latest.consent_id, { withdrawn_at: nowIso });
    }
  } catch (error) {
    logger.error("Failed to mark consent withdrawn", {
      leadId: lead.lead_id,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const followups = await tables.followups.list();
    if (!tables.followups.updateById) return;
    for (const followup of followups) {
      if (followup.lead_id === lead.lead_id && followup.status === "pending" && !followup.archived_at) {
        await tables.followups.updateById(followup.followup_id, {
          status: "cancelled",
          outcome: "do_not_contact",
          completed_at: nowIso,
          updated_at: nowIso,
        });
      }
    }
  } catch (error) {
    logger.error("Failed to cancel follow-ups after consent withdrawal", {
      leadId: lead.lead_id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function listLeads(
  principal: Principal,
  query: LeadListQuery,
  deps: LeadAdminDeps = {},
): Promise<LeadListResult> {
  assertPermission(principal, "leads:read");
  const tables = resolveTables(deps);
  const leads = await tables.leads.list();
  const filtered = filterVisibleLeads(principal, leads, query);

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const start = (query.page - 1) * query.pageSize;

  return {
    items: filtered.slice(start, start + query.pageSize),
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages,
  };
}

export async function getLeadDetails(
  principal: Principal,
  leadId: string,
  deps: LeadAdminDeps = {},
): Promise<LeadDetails> {
  assertPermission(principal, "leads:read");
  const tables = resolveTables(deps);
  const lead = await requireLead(tables, principal, leadId);

  const [activities, consentLogs, followups, appointments] = await Promise.all([
    tables.activities.list(),
    tables.consentLogs.list(),
    tables.followups.list(),
    tables.appointments ? tables.appointments.list() : Promise.resolve([] as AppointmentRow[]),
  ]);

  return {
    lead,
    activities: activities
      .filter((activity) => activity.lead_id === lead.lead_id)
      .sort((a, b) => timestamp(a.created_at) - timestamp(b.created_at)),
    consentLogs: consentLogs
      .filter((log) => log.lead_id === lead.lead_id)
      .sort((a, b) => timestamp(a.consent_timestamp) - timestamp(b.consent_timestamp)),
    followups: followups
      .filter((followup) => followup.lead_id === lead.lead_id)
      .sort((a, b) => timestamp(a.due_date) - timestamp(b.due_date)),
    appointments: appointments
      .filter((appointment) => appointment.lead_id === lead.lead_id)
      .sort((a, b) => timestamp(a.appointment_date) - timestamp(b.appointment_date)),
  };
}

/** All scoped leads for the pipeline board, newest first. */
export async function getPipelineLeads(
  principal: Principal,
  deps: LeadAdminDeps = {},
): Promise<LeadRow[]> {
  assertPermission(principal, "pipeline:read");
  const tables = resolveTables(deps);
  const leads = await tables.leads.list();
  return leads
    .filter(isVisibleLead)
    .filter((lead) => isLeadInScope(principal, lead))
    .sort((a, b) => timestamp(b.created_at) - timestamp(a.created_at));
}

/** Distinct lead sources visible to the principal, for filter dropdowns. */
export async function listLeadSources(
  principal: Principal,
  deps: LeadAdminDeps = {},
): Promise<string[]> {
  assertPermission(principal, "leads:read");
  const tables = resolveTables(deps);
  const leads = await tables.leads.list();
  return [
    ...new Set(
      leads
        .filter(isVisibleLead)
        .filter((lead) => isLeadInScope(principal, lead))
        .map((lead) => (lead.source ?? "").trim())
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));
}

/** Authorised CSV export of all leads matching the supplied filters. */
export async function exportLeads(
  principal: Principal,
  query: LeadListQuery,
  deps: LeadAdminDeps = {},
): Promise<LeadRow[]> {
  assertPermission(principal, "leads:export");
  const tables = resolveTables(deps);
  const leads = await tables.leads.list();
  const exported = filterVisibleLeads(principal, leads, query);
  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action: "leads.exported",
      entityType: "lead",
      summary: `Lead CSV export (${exported.length} rows)`,
      changes: { rowCount: exported.length },
    },
    { repository: deps.audits, now: deps.now },
  );
  return exported;
}

export async function updateLead(
  principal: Principal,
  leadId: string,
  patch: LeadPatchInput,
  deps: LeadAdminDeps = {},
): Promise<LeadRow> {
  assertPermission(principal, "leads:write");
  const tables = resolveTables(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const lead = await requireLead(tables, principal, leadId);

  if (patch.assignedTo !== undefined && patch.assignedTo !== lead.assigned_to) {
    assertPermission(principal, "leads:assign");
  }
  if (patch.status === "converted") {
    assertPermission(principal, "leads:convert");
  }

  const update: Partial<LeadRow> = {
    updated_at: nowIso,
    updated_by: principal.id,
  };

  if (patch.status !== undefined) update.status = patch.status;
  if (patch.stageKey !== undefined) update.stage_key = patch.stageKey;
  else if (patch.status !== undefined) update.stage_key = stageForStatus(patch.status);
  if (patch.priority !== undefined) update.priority = patch.priority as LeadPriority;
  if (patch.assignedTo !== undefined) update.assigned_to = patch.assignedTo;
  if (patch.customerName !== undefined) update.customer_name = patch.customerName;
  if (patch.mobileNumber !== undefined) update.mobile_number = patch.mobileNumber;
  if (patch.city !== undefined) update.city = patch.city;
  if (patch.state !== undefined) update.state = patch.state;
  if (patch.productInterest !== undefined) update.product_interest = patch.productInterest;
  if (patch.message !== undefined) update.message = patch.message;
  if (patch.nextFollowUpAt !== undefined) update.next_follow_up_at = patch.nextFollowUpAt;
  if (patch.lastContactedAt !== undefined) update.last_contacted_at = patch.lastContactedAt;
  if (patch.lostReason !== undefined) update.lost_reason = patch.lostReason;
  if (patch.status === "contacted" && patch.lastContactedAt === undefined) {
    update.last_contacted_at = nowIso;
  }

  if (patch.withdrawConsent) {
    update.consent = "FALSE";
    update.status = "not_interested";
    update.stage_key = "closed";
    update.lost_reason = "consent_withdrawn";
  }

  if (patch.status === "converted" && !lead.customer_id && tables.customers) {
    const customerId = createId("CUS");
    await tables.customers.append({
      customer_id: customerId,
      lead_id: lead.lead_id,
      name: patch.customerName ?? lead.customer_name,
      mobile: patch.mobileNumber ?? lead.mobile_number,
      city: patch.city ?? lead.city,
      state: patch.state ?? lead.state,
      primary_product_id: lead.product_interest_id,
      purchase_date: nowIso.slice(0, 10),
      status: "active",
      consent_to_contact: lead.consent,
      created_at: nowIso,
      updated_at: nowIso,
      created_by: principal.id,
      updated_by: principal.id,
      version: 1,
    });
    update.customer_id = customerId;
  }

  const updated = await updateLeadRow(tables, lead.lead_id, update, patch.expectedVersion);

  if (patch.withdrawConsent) {
    await markConsentWithdrawn(tables, lead, nowIso);
    await tables.activities.append({
      activity_id: createId("ACT"),
      lead_id: lead.lead_id,
      customer_id: lead.customer_id,
      activity_type: "consent_withdrawn",
      direction: "internal",
      channel: "admin",
      outcome: "do_not_contact",
      description: "Consent withdrawn; do not contact",
      performed_by: principal.id,
      created_at: nowIso,
    } satisfies LeadActivityRow);
  }

  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action: patch.withdrawConsent
        ? "lead.consent_withdrawn"
        : patch.status === "converted"
          ? "lead.converted"
          : patch.assignedTo !== undefined && patch.assignedTo !== lead.assigned_to
            ? "lead.assigned"
            : patch.status !== undefined
              ? "lead.status_changed"
              : "lead.updated",
      entityType: "lead",
      entityId: lead.lead_id,
      summary: patch.withdrawConsent
        ? "Lead consent withdrawn"
        : patch.status !== undefined
          ? `Lead status changed to ${patch.status}`
          : "Lead updated",
      changes: {
        fields: Object.keys(update).filter((key) => key !== "updated_at" && key !== "updated_by"),
      },
    },
    { repository: deps.audits, now: deps.now },
  );

  return updated;
}

export async function addLeadActivity(
  principal: Principal,
  leadId: string,
  input: LeadActivityCreateInput,
  deps: LeadAdminDeps = {},
): Promise<LeadActivityRow> {
  assertPermission(principal, "leads:write");
  const tables = resolveTables(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const lead = await requireLead(tables, principal, leadId);

  const channel =
    input.channel ??
    (input.activityType === "call" || input.activityType === "callback"
      ? "phone"
      : input.activityType === "whatsapp"
        ? "whatsapp"
        : input.activityType === "email"
          ? "email"
          : undefined);

  const activity: LeadActivityRow = {
    activity_id: createId("ACT"),
    lead_id: lead.lead_id,
    customer_id: lead.customer_id,
    activity_type: input.activityType,
    direction: input.direction ?? (input.activityType === "note" ? "internal" : "outbound"),
    channel,
    outcome: input.outcome,
    description: input.description,
    metadata_json: input.metadataJson,
    performed_by: principal.id,
    created_at: nowIso,
  };

  await tables.activities.append(activity);

  const contactLike = ["call", "callback", "whatsapp", "email"].includes(input.activityType);
  if (contactLike && (lead.status === "new" || lead.status === "callback_pending")) {
    try {
      await updateLeadRow(tables, lead.lead_id, {
        status: "contacted",
        stage_key: "contacted",
        last_contacted_at: nowIso,
        updated_at: nowIso,
        updated_by: principal.id,
      });
    } catch (error) {
      logger.error("Failed to mark lead contacted after activity", {
        leadId: lead.lead_id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return activity;
}
