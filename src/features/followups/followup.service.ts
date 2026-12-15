import "server-only";

import { assertPermission, can, requireScope, type Principal } from "@/lib/auth/guards";
import { ForbiddenError, NotFoundError, UpstreamError } from "@/lib/errors";
import { getLeadTables } from "@/features/leads/lead.repository";
import type {
  FollowupRow,
  LeadActivityRow,
  LeadRow,
  LeadTable,
} from "@/features/leads/lead.types";
import { createId } from "@/lib/utils/id";

import type {
  FollowupCreateInput,
  FollowupListQuery,
  FollowupUpdateInput,
} from "./followup.schema";

/**
 * Follow-up management. Create, complete, cancel and reschedule follow-ups.
 * Every query applies the caller's row scope; every mutation re-checks the
 * follow-up permission on the server.
 */

export interface FollowupTables {
  followups: LeadTable<FollowupRow>;
  leads: LeadTable<LeadRow>;
  activities: LeadTable<LeadActivityRow>;
}

export interface FollowupDeps {
  tables?: FollowupTables;
  now?: () => number;
}

function resolveTables(deps: FollowupDeps): FollowupTables {
  if (deps.tables) return deps.tables;
  const tables = getLeadTables();
  return {
    followups: tables.followups,
    leads: tables.leads,
    activities: tables.activities,
  };
}

function timestamp(value: string | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function istDateKey(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

async function scopedFollowups(
  principal: Principal,
  tables: FollowupTables,
): Promise<FollowupRow[]> {
  const scope = requireScope(principal);
  if (scope.kind === "none") return [];
  const followups = (await tables.followups.list()).filter(
    (followup) => !followup.archived_at,
  );
  if (scope.kind === "all") return followups;

  const leads = await tables.leads.list();
  const allowed = new Set(
    leads.filter((lead) => lead.assigned_to === principal.id).map((lead) => lead.lead_id),
  );
  return followups.filter(
    (followup) =>
      followup.assigned_to === principal.id ||
      (followup.lead_id !== undefined && allowed.has(followup.lead_id)),
  );
}

export async function listFollowups(
  principal: Principal,
  query: FollowupListQuery,
  deps: FollowupDeps = {},
): Promise<FollowupRow[]> {
  assertPermission(principal, "followups:read");
  const tables = resolveTables(deps);
  const nowMs = deps.now?.() ?? Date.now();
  const today = istDateKey(nowMs);

  return (await scopedFollowups(principal, tables))
    .filter((followup) => (query.assignedTo ? followup.assigned_to === query.assignedTo : true))
    .filter((followup) => (query.leadId ? followup.lead_id === query.leadId : true))
    .filter((followup) => (query.status ? followup.status === query.status : true))
    .filter((followup) => {
      switch (query.tab) {
        case "overdue":
          return followup.status === "pending" && timestamp(followup.due_date) < nowMs;
        case "today":
          return followup.status === "pending" && istDateKey(followup.due_date) === today;
        case "upcoming":
          return followup.status === "pending" && timestamp(followup.due_date) > nowMs;
        case "completed":
          return followup.status === "completed";
        default:
          return true;
      }
    })
    .sort((a, b) => timestamp(a.due_date) - timestamp(b.due_date));
}

export interface FollowupLeadIndexEntry {
  leadId: string;
  name: string;
  mobile: string;
}

/** Minimal lead index (id/name/mobile) for rendering follow-up lists. */
export async function listFollowupLeadIndex(
  principal: Principal,
  deps: FollowupDeps = {},
): Promise<FollowupLeadIndexEntry[]> {
  assertPermission(principal, "followups:read");
  const tables = resolveTables(deps);
  const scope = requireScope(principal);
  if (scope.kind === "none") return [];

  const leads = await tables.leads.list();
  return leads
    .filter((lead) => !lead.archived_at)
    .filter((lead) => scope.kind === "all" || lead.assigned_to === principal.id)
    .map((lead) => ({
      leadId: lead.lead_id,
      name: lead.customer_name,
      mobile: lead.mobile_number,
    }));
}

async function requireVisibleFollowup(
  principal: Principal,
  tables: FollowupTables,
  followupId: string,
): Promise<FollowupRow> {
  const visible = await scopedFollowups(principal, tables);
  const followup = visible.find((item) => item.followup_id === followupId);
  if (!followup) throw new NotFoundError("Follow-up not found");
  return followup;
}

async function requireLeadVisible(
  principal: Principal,
  tables: FollowupTables,
  leadId: string,
): Promise<LeadRow> {
  const leads = await tables.leads.list();
  const lead = leads.find((item) => item.lead_id === leadId && !item.archived_at);
  if (!lead) throw new NotFoundError("Lead not found");
  const scope = requireScope(principal);
  if (scope.kind === "none") throw new NotFoundError("Lead not found");
  if (scope.kind === "assigned" && lead.assigned_to !== principal.id) {
    throw new NotFoundError("Lead not found");
  }
  return lead;
}

export async function createFollowup(
  principal: Principal,
  input: FollowupCreateInput,
  deps: FollowupDeps = {},
): Promise<FollowupRow> {
  assertPermission(principal, "followups:write");
  const tables = resolveTables(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const lead = await requireLeadVisible(principal, tables, input.leadId);

  let assignedTo = input.assignedTo?.trim() || lead.assigned_to || principal.id;
  const scope = requireScope(principal);
  if (scope.kind === "assigned" && assignedTo !== principal.id) {
    if (!can(principal, "leads:assign")) {
      assignedTo = principal.id;
    }
  }

  const followup: FollowupRow = {
    followup_id: createId("FUP"),
    lead_id: lead.lead_id,
    customer_id: lead.customer_id,
    assigned_to: assignedTo,
    channel: input.channel,
    priority: input.priority,
    due_date: input.dueAt,
    reminder_type: input.reminderType ?? "follow_up",
    status: "pending",
    notes: input.notes,
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };

  await tables.followups.append(followup);

  if (tables.activities) {
    try {
      await tables.activities.append({
        activity_id: createId("ACT"),
        lead_id: lead.lead_id,
        customer_id: lead.customer_id,
        activity_type: "followup_scheduled",
        direction: "internal",
        channel: input.channel,
        description: `Follow-up scheduled for ${input.dueAt}`,
        performed_by: principal.id,
        created_at: nowIso,
      });
    } catch {
      // Activity logging must not block the follow-up itself.
    }
  }

  if (tables.leads.updateById) {
    try {
      await tables.leads.updateById(lead.lead_id, {
        next_follow_up_at: input.dueAt,
        updated_at: nowIso,
        updated_by: principal.id,
      });
    } catch {
      // Non-critical denormalised field.
    }
  }

  return followup;
}

export async function updateFollowup(
  principal: Principal,
  followupId: string,
  input: FollowupUpdateInput,
  deps: FollowupDeps = {},
): Promise<FollowupRow> {
  assertPermission(principal, "followups:write");
  const tables = resolveTables(deps);
  const nowMs = deps.now?.() ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const followup = await requireVisibleFollowup(principal, tables, followupId);

  if (!tables.followups.updateById) {
    throw new UpstreamError("Follow-up updates are unavailable");
  }

  const patch: Partial<FollowupRow> = {
    updated_at: nowIso,
    updated_by: principal.id,
  };

  if (input.dueAt !== undefined) {
    patch.due_date = input.dueAt;
    if (followup.status !== "pending") patch.status = "pending";
  }
  if (input.assignedTo !== undefined) {
    const scope = requireScope(principal);
    if (scope.kind === "assigned" && input.assignedTo !== principal.id) {
      throw new ForbiddenError("You can only assign follow-ups to yourself");
    }
    patch.assigned_to = input.assignedTo;
  }
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.outcome !== undefined) patch.outcome = input.outcome;

  if (input.status !== undefined) {
    patch.status = input.status;
    if (input.status === "completed") {
      patch.completed_at = nowIso;
      patch.completed_by = principal.id;
    }
    if (input.status === "pending") {
      patch.completed_at = "";
      patch.completed_by = "";
    }
  }

  const updated = await tables.followups.updateById(followup.followup_id, patch);

  if (input.status === "completed" && followup.lead_id) {
    try {
      await tables.activities.append({
        activity_id: createId("ACT"),
        lead_id: followup.lead_id,
        customer_id: followup.customer_id,
        activity_type: "followup_completed",
        direction: "internal",
        channel: followup.channel,
        outcome: input.outcome,
        description: input.outcome
          ? `Follow-up completed: ${input.outcome}`
          : "Follow-up marked complete",
        performed_by: principal.id,
        created_at: nowIso,
      });
    } catch {
      // Non-critical.
    }
  }

  return updated;
}

export async function deleteFollowup(
  principal: Principal,
  followupId: string,
  deps: FollowupDeps = {},
): Promise<FollowupRow> {
  assertPermission(principal, "followups:write");
  const tables = resolveTables(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const followup = await requireVisibleFollowup(principal, tables, followupId);
  if (!tables.followups.updateById) {
    throw new UpstreamError("Follow-up updates are unavailable");
  }
  return tables.followups.updateById(followup.followup_id, {
    status: "cancelled",
    archived_at: nowIso,
    updated_at: nowIso,
    updated_by: principal.id,
  });
}
