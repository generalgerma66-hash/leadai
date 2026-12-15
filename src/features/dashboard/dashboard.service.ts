import "server-only";

import { assertAnyPermission, can, requireScope, type Principal } from "@/lib/auth/guards";
import { logger } from "@/lib/logging";
import { getLeadTables } from "@/features/leads/lead.repository";
import type { FollowupRow, LeadRow, LeadTable } from "@/features/leads/lead.types";
import { LEAD_STATUSES } from "@/features/leads/lead.types";

/**
 * Dashboard aggregation service.
 *
 * All metrics are computed from the live Leads/Followups worksheets. No figure
 * is hard-coded. Row-level scope is applied here, so a sales executive only
 * sees numbers for leads assigned to them.
 */

export interface DashboardTables {
  leads: LeadTable<LeadRow>;
  followups: LeadTable<FollowupRow>;
}

export interface DashboardDeps {
  tables?: DashboardTables;
  now?: () => number;
}

export interface DashboardMetric {
  key: string;
  label: string;
  value: number;
  suffix?: string;
}

export interface DistributionPoint {
  name: string;
  value: number;
}

export interface TrendPoint {
  date: string;
  enquiries: number;
}

export interface PipelinePoint {
  key: string;
  label: string;
  count: number;
}

export interface DashboardFollowup extends FollowupRow {
  customer_name?: string;
}

export interface DashboardData {
  generatedAt: string;
  metrics: DashboardMetric[];
  engagement: DashboardMetric[];
  enquiriesByDate: TrendPoint[];
  enquiriesByState: DistributionPoint[];
  enquiriesByCity: DistributionPoint[];
  leadSources: DistributionPoint[];
  productInterests: DistributionPoint[];
  pipeline: PipelinePoint[];
  recentLeads: LeadRow[];
  pendingCallbacks: LeadRow[];
  upcomingFollowups: DashboardFollowup[];
}

export interface NotificationSummary {
  pendingCallbacks: number;
  overdueFollowups: number;
  todayFollowups: number;
}

const STAGE_LABELS: Record<string, string> = {
  new: "New",
  callback_pending: "Callback pending",
  contacted: "Contacted",
  interested: "Interested",
  consultation_scheduled: "Consultation scheduled",
  product_demonstration: "Product demonstration",
  converted: "Converted",
  not_interested: "Not interested",
  invalid_number: "Invalid number",
};

function resolveTables(deps: DashboardDeps): DashboardTables {
  if (deps.tables) return deps.tables;
  const tables = getLeadTables();
  return { leads: tables.leads, followups: tables.followups };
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

function inScope(principal: Principal, lead: LeadRow): boolean {
  const scope = requireScope(principal);
  if (scope.kind === "all") return true;
  if (scope.kind === "assigned") return lead.assigned_to === principal.id;
  return false;
}

function visibleLeads(principal: Principal, leads: LeadRow[]): LeadRow[] {
  return leads.filter((lead) => !lead.archived_at && inScope(principal, lead));
}

function countBy(
  values: Array<string | undefined>,
  fallback = "Not provided",
): DistributionPoint[] {
  const map = new Map<string, number>();
  for (const raw of values) {
    const key = (raw ?? "").trim() || fallback;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

function scopedFollowups(
  principal: Principal,
  followups: FollowupRow[],
  leads: LeadRow[],
): FollowupRow[] {
  const scope = requireScope(principal);
  if (scope.kind === "all") return followups;
  if (scope.kind === "none") return [];
  const allowedLeadIds = new Set(leads.map((lead) => lead.lead_id));
  return followups.filter(
    (followup) =>
      followup.assigned_to === principal.id ||
      (followup.lead_id !== undefined && allowedLeadIds.has(followup.lead_id)),
  );
}

export async function getDashboardData(
  principal: Principal,
  deps: DashboardDeps = {},
): Promise<DashboardData> {
  assertAnyPermission(principal, ["analytics:read", "leads:read"]);
  const tables = resolveTables(deps);
  const nowMs = deps.now?.() ?? Date.now();

  const [allLeads, allFollowups] = await Promise.all([
    tables.leads.list(),
    tables.followups.list(),
  ]);
  const leads = visibleLeads(principal, allLeads);
  const followups = scopedFollowups(principal, allFollowups, leads);

  const total = leads.length;
  const statusCount = (status: string) => leads.filter((lead) => lead.status === status).length;
  const converted = statusCount("converted");

  const metrics: DashboardMetric[] = [
    { key: "total", label: "Total enquiries", value: total },
    { key: "new", label: "New enquiries", value: statusCount("new") },
    { key: "callbacks", label: "Pending callbacks", value: statusCount("callback_pending") },
    { key: "contacted", label: "Contacted leads", value: statusCount("contacted") },
    { key: "interested", label: "Interested leads", value: statusCount("interested") },
    {
      key: "consultations",
      label: "Consultations booked",
      value: statusCount("consultation_scheduled"),
    },
    { key: "converted", label: "Converted leads", value: converted },
    {
      key: "conversion",
      label: "Conversion rate",
      value: total > 0 ? Math.round((converted / total) * 1000) / 10 : 0,
      suffix: "%",
    },
  ];

  const pendingFollowups = followups.filter(
    (followup) => followup.status === "pending" && !followup.archived_at,
  );
  const todayKey = istDateKey(nowMs);
  const engagement: DashboardMetric[] = [
    {
      key: "overdue",
      label: "Overdue follow-ups",
      value: pendingFollowups.filter((item) => timestamp(item.due_date) < nowMs).length,
    },
    {
      key: "today",
      label: "Due today",
      value: pendingFollowups.filter((item) => istDateKey(item.due_date) === todayKey).length,
    },
    { key: "pending", label: "Open follow-ups", value: pendingFollowups.length },
    {
      key: "unassigned",
      label: "Unassigned leads",
      value: leads.filter((lead) => !lead.assigned_to).length,
    },
  ];

  const windowDays = 14;
  const trend: TrendPoint[] = [];
  for (let offset = windowDays - 1; offset >= 0; offset -= 1) {
    const date = new Date(nowMs - offset * 24 * 60 * 60 * 1000);
    const key = istDateKey(date);
    trend.push({
      date: key.slice(5),
      enquiries: leads.filter((lead) => istDateKey(lead.created_at) === key).length,
    });
  }

  const pipeline: PipelinePoint[] = LEAD_STATUSES.map((status) => ({
    key: status,
    label: STAGE_LABELS[status] ?? status,
    count: statusCount(status),
  }));

  const upcomingFollowups = pendingFollowups
    .slice()
    .sort((a, b) => timestamp(a.due_date) - timestamp(b.due_date))
    .slice(0, 8)
    .map((followup) => ({
      ...followup,
      customer_name: leads.find((lead) => lead.lead_id === followup.lead_id)?.customer_name,
    }));

  return {
    generatedAt: new Date(nowMs).toISOString(),
    metrics,
    engagement,
    enquiriesByDate: trend,
    enquiriesByState: countBy(leads.map((lead) => lead.state)).slice(0, 8),
    enquiriesByCity: countBy(leads.map((lead) => lead.city)).slice(0, 8),
    leadSources: countBy(leads.map((lead) => lead.source)),
    productInterests: countBy(leads.map((lead) => lead.product_interest)).slice(0, 8),
    pipeline,
    recentLeads: leads
      .slice()
      .sort((a, b) => timestamp(b.created_at) - timestamp(a.created_at))
      .slice(0, 6),
    pendingCallbacks: leads
      .filter((lead) => lead.status === "callback_pending")
      .sort((a, b) => timestamp(b.created_at) - timestamp(a.created_at))
      .slice(0, 8),
    upcomingFollowups,
  };
}

export async function getNotificationSummary(
  principal: Principal,
  deps: DashboardDeps = {},
): Promise<NotificationSummary> {
  if (!can(principal, "leads:read") && !can(principal, "analytics:read")) {
    return { pendingCallbacks: 0, overdueFollowups: 0, todayFollowups: 0 };
  }

  try {
    const tables = resolveTables(deps);
    const nowMs = deps.now?.() ?? Date.now();
    const [allLeads, allFollowups] = await Promise.all([
      tables.leads.list(),
      tables.followups.list(),
    ]);
    const leads = visibleLeads(principal, allLeads);
    const followups = scopedFollowups(principal, allFollowups, leads).filter(
      (followup) => followup.status === "pending" && !followup.archived_at,
    );
    const todayKey = istDateKey(nowMs);

    return {
      pendingCallbacks: leads.filter((lead) => lead.status === "callback_pending").length,
      overdueFollowups: followups.filter((item) => timestamp(item.due_date) < nowMs).length,
      todayFollowups: followups.filter((item) => istDateKey(item.due_date) === todayKey).length,
    };
  } catch (error) {
    logger.warn("Notification summary unavailable", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { pendingCallbacks: 0, overdueFollowups: 0, todayFollowups: 0 };
  }
}
