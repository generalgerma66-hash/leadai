import "server-only";

import { tryGetServerEnv, type ServerEnv } from "@/config/env";
import { assertPermission, type Principal } from "@/lib/auth/guards";
import { ValidationError } from "@/lib/errors";
import {
  getGa4Client,
  normalizeGa4PropertyId,
  type Ga4Client,
} from "@/lib/google/analytics";
import {
  createAppointmentsRepository,
  type AppointmentRow,
} from "@/lib/google-sheets/appointments";
import { createBrandsRepository, type BrandRow } from "@/lib/google-sheets/brands";
import { createFollowupsRepository, type FollowupRow } from "@/lib/google-sheets/followups";
import { createLeadsRepository } from "@/lib/google-sheets/leads";
import { createProductsRepository, type ProductRow } from "@/lib/google-sheets/products";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { createUsersRepository, type UserRow } from "@/lib/google-sheets/users";
import { getLeadTables } from "@/features/leads/lead.repository";
import type {
  LeadActivityRow,
  LeadRow,
  LeadTable,
} from "@/features/leads/lead.types";

import {
  analyticsFiltersSchema,
  enumerateDateKeys,
  istDateKey,
  normalizeAnalyticsFilter,
  parseProductFilter,
  percentage,
  resolveAnalyticsRange,
  type AnalyticsFiltersInput,
  type ResolvedAnalyticsRange,
} from "./analytics.schema";

/**
 * Server-side analytics aggregation.
 *
 * CRM metrics are computed from actual lead, appointment and follow-up rows
 * after row-scope and filter application. GA4 sessions, Search Console
 * clicks/impressions and CRM enquiries are kept as separate sources and are
 * never presented as interchangeable totals. Revenue is `not_recorded` because
 * the application has no actual sale-amount field; catalogue asking prices are
 * not treated as revenue.
 */

export interface Ga4FeatureConfig {
  enabled: boolean;
  propertyId: string;
  cacheTtlMs: number;
}

export function ga4ConfigFromEnv(env: ServerEnv | null): Ga4FeatureConfig {
  if (!env) return { enabled: false, propertyId: "", cacheTtlMs: 3_600_000 };
  return {
    enabled: Boolean(env.GOOGLE_GA4_ENABLED || env.FEATURE_GA4),
    propertyId: env.GA4_PROPERTY_ID.trim(),
    cacheTtlMs: env.GA4_CACHE_TTL_SECONDS * 1000,
  };
}

export interface AnalyticsServiceDeps {
  leads?: SheetRepository<LeadRow>;
  followups?: SheetRepository<FollowupRow>;
  appointments?: SheetRepository<AppointmentRow>;
  activities?: LeadTable<LeadActivityRow>;
  products?: SheetRepository<ProductRow>;
  brands?: SheetRepository<BrandRow>;
  users?: SheetRepository<UserRow>;
  ga4Client?: Ga4Client;
  ga4Config?: Ga4FeatureConfig;
  now?: () => number;
  cache?: Map<string, AnalyticsCacheEntry>;
  cacheTtlMs?: number;
}

interface AnalyticsCacheEntry {
  expiresAt: number;
  value: AnalyticsDashboard;
}

const defaultCache = new Map<string, AnalyticsCacheEntry>();

export function resetAnalyticsCacheForTests(): void {
  defaultCache.clear();
}

export type AnalyticsDatasetStatus = "available" | "unavailable";
export type ExternalSourceStatus =
  | "available"
  | "not_configured"
  | "not_authorized"
  | "unavailable";

export interface LeadMetrics {
  totalEnquiries: number;
  newEnquiries: number;
  pendingCallbacks: number;
  callbackCompleted: number;
  callbackCompletionRate: number | null;
  contactedLeads: number;
  interestedLeads: number;
  appointmentBookings: number;
  productDemonstrations: number;
  convertedLeads: number;
  lostLeads: number;
  conversionRate: number | null;
}

export interface MetricComparison {
  totalEnquiries: MetricDelta;
  newEnquiries: MetricDelta;
  contactedLeads: MetricDelta;
  interestedLeads: MetricDelta;
  appointmentBookings: MetricDelta;
  productDemonstrations: MetricDelta;
  convertedLeads: MetricDelta;
  lostLeads: MetricDelta;
  conversionRate: MetricDelta;
}

export interface MetricDelta {
  current: number | null;
  previous: number | null;
  delta: number | null;
}

export interface DailyPoint {
  date: string;
  label: string;
  enquiries: number;
  converted: number;
}

export interface DistributionPoint {
  name: string;
  value: number;
}

export interface PipelinePoint {
  key: string;
  label: string;
  count: number;
}

export interface GeographyPoint {
  name: string;
  enquiries: number;
  converted: number;
  conversionRate: number | null;
  appointments: number;
}

export interface ProductPoint {
  key: string;
  label: string;
  brand: string | null;
  enquiries: number;
  converted: number;
  conversionRate: number | null;
  revenue: number | null;
  revenueStatus: "not_recorded";
}

export interface BrandPoint {
  name: string;
  enquiries: number;
  converted: number;
  conversionRate: number | null;
}

export interface SalespersonPoint {
  id: string;
  name: string;
  enquiries: number;
  newEnquiries: number;
  contactedLeads: number;
  interestedLeads: number;
  appointments: number;
  demonstrations: number;
  converted: number;
  lost: number;
  conversionRate: number | null;
  pendingFollowups: number;
  overdueFollowups: number;
  averageResponseHours: number | null;
  medianResponseHours: number | null;
  responseSampleCount: number;
}

export interface Ga4Analytics {
  status: ExternalSourceStatus;
  propertyId: string | null;
  startDate: string;
  endDate: string;
  totalSessions: number | null;
  organicSessions: number | null;
  googleOrganicSessions: number | null;
  note: string;
}

export interface OrganicAnalytics {
  ga4: Ga4Analytics;
  crmOrganicEnquiries: number;
  crmOrganicConverted: number;
  crmOrganicConversionRate: number | null;
}

export interface AnalyticsFilterOptions {
  states: string[];
  cities: string[];
  sources: string[];
  products: Array<{ value: string; label: string }>;
  salespeople: Array<{ id: string; name: string }>;
}

export interface AnalyticsDashboard {
  generatedAt: string;
  filters: AnalyticsFiltersInput;
  range: ResolvedAnalyticsRange;
  scopeLabel: string;
  leadMetrics: LeadMetrics;
  comparison: MetricComparison;
  dailyTrend: DailyPoint[];
  leadSources: DistributionPoint[];
  pipeline: PipelinePoint[];
  geography: {
    byState: GeographyPoint[];
    byCity: GeographyPoint[];
    conversionByCity: GeographyPoint[];
    appointmentsByCity: DistributionPoint[];
    salesByLocation: Array<{
      city: string;
      state: string | null;
      enquiries: number;
      converted: number;
      conversionRate: number | null;
      appointments: number;
      topSalesperson: string | null;
    }>;
  };
  products: {
    byProduct: ProductPoint[];
    byBrand: BrandPoint[];
    revenueStatus: "not_recorded";
    revenueNote: string;
  };
  sales: {
    bySalesperson: SalespersonPoint[];
    lostReasons: DistributionPoint[];
    pendingFollowups: number;
    overdueFollowups: number;
    averageResponseHours: number | null;
    medianResponseHours: number | null;
    responseSampleCount: number;
    revenue: number | null;
    revenueStatus: "not_recorded";
  };
  organic: OrganicAnalytics;
  filterOptions: AnalyticsFilterOptions;
  dataQuality: {
    totalScopedLeads: number;
    missingState: number;
    missingCity: number;
    missingProduct: number;
    unassignedLeads: number;
    invalidCreatedDates: number;
  };
  availability: Record<string, AnalyticsDatasetStatus>;
}

const LOST_STATUSES = new Set(["not_interested", "invalid_number"]);
const CONTACTED_STATUSES = new Set([
  "contacted",
  "interested",
  "consultation_scheduled",
  "product_demonstration",
  "converted",
]);

const PIPELINE_LABELS: Record<string, string> = {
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

function timestamp(value: string | undefined): number {
  if (!value) return Number.NaN;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function analyticsScope(principal: Principal): { kind: "all" } | { kind: "assigned"; userId: string } {
  if (principal.role === "sales_executive") return { kind: "assigned", userId: principal.id };
  return { kind: "all" };
}

function inAnalyticsScope(
  principal: Principal,
  lead: LeadRow,
): boolean {
  const scope = analyticsScope(principal);
  return scope.kind === "all" || lead.assigned_to === principal.id;
}

interface ResolvedProduct {
  key: string;
  label: string;
  brand: string | null;
  productId: string | null;
}

function resolveLeadProduct(
  lead: LeadRow,
  productsById: Map<string, ProductRow>,
  productsByNormalizedName: Map<string, ProductRow>,
  brandNameById: Map<string, string>,
): ResolvedProduct | null {
  const productId = lead.product_interest_id?.trim();
  const interestText = lead.product_interest?.trim();

  const direct = productId ? productsById.get(productId) : undefined;
  const byText = interestText
    ? productsByNormalizedName.get(normalizeAnalyticsFilter(interestText))
    : undefined;
  const product = direct ?? byText;

  if (product) {
    return {
      key: product.product_id,
      label: product.product_name,
      brand: product.brand_id ? brandNameById.get(product.brand_id) ?? null : null,
      productId: product.product_id,
    };
  }
  if (interestText) {
    return { key: `text:${normalizeAnalyticsFilter(interestText)}`, label: interestText, brand: null, productId: null };
  }
  return null;
}

function leadMatchesProduct(
  lead: LeadRow,
  resolved: ResolvedProduct | null,
  filter: string | undefined,
): boolean {
  if (!filter) return true;
  const parsed = parseProductFilter(filter);
  if (parsed.id && (lead.product_interest_id === parsed.id || resolved?.productId === parsed.id)) return true;
  if (parsed.text) {
    return (
      normalizeAnalyticsFilter(lead.product_interest) === parsed.text ||
      (resolved ? normalizeAnalyticsFilter(resolved.label) === parsed.text : false)
    );
  }
  return false;
}

function leadMatchesAttributes(
  lead: LeadRow,
  filters: AnalyticsFiltersInput,
  resolved: ResolvedProduct | null,
): boolean {
  if (filters.state && normalizeAnalyticsFilter(lead.state) !== normalizeAnalyticsFilter(filters.state)) return false;
  if (filters.city && normalizeAnalyticsFilter(lead.city) !== normalizeAnalyticsFilter(filters.city)) return false;
  if (filters.source && normalizeAnalyticsFilter(lead.source) !== normalizeAnalyticsFilter(filters.source)) return false;
  if (filters.salesperson && lead.assigned_to !== filters.salesperson) return false;
  return leadMatchesProduct(lead, resolved, filters.product);
}

function isCallbackPending(lead: LeadRow): boolean {
  return lead.status === "callback_pending";
}

function isCallbackCompleted(lead: LeadRow): boolean {
  if (Number.isFinite(timestamp(lead.last_contacted_at))) return true;
  return Boolean(lead.status && lead.status !== "new" && lead.status !== "callback_pending");
}

function metricDelta(current: number | null, previous: number | null): MetricDelta {
  return {
    current,
    previous,
    delta: current === null || previous === null ? null : Math.round((current - previous) * 10) / 10,
  };
}

function buildLeadMetrics(
  cohort: LeadRow[],
  appointmentsInRange: AppointmentRow[],
): LeadMetrics {
  const total = cohort.length;
  const converted = cohort.filter((lead) => lead.status === "converted").length;
  const completed = cohort.filter(isCallbackCompleted).length;
  return {
    totalEnquiries: total,
    newEnquiries: cohort.filter((lead) => lead.status === "new" || lead.status === "callback_pending").length,
    pendingCallbacks: cohort.filter(isCallbackPending).length,
    callbackCompleted: completed,
    callbackCompletionRate: percentage(completed, total),
    contactedLeads: cohort.filter((lead) => lead.status === "contacted").length,
    interestedLeads: cohort.filter((lead) => lead.status === "interested").length,
    appointmentBookings: appointmentsInRange.length,
    productDemonstrations: appointmentsInRange.filter((appointment) => appointment.appointment_type === "demo").length,
    convertedLeads: converted,
    lostLeads: cohort.filter((lead) => LOST_STATUSES.has(lead.status)).length,
    conversionRate: percentage(converted, total),
  };
}

function groupCounts<T>(
  rows: T[],
  getKey: (row: T) => string | null | undefined,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const key = getKey(row)?.trim();
    if (!key) continue;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

function distributionFromCounts(counts: Map<string, number>, limit = 10): DistributionPoint[] {
  return [...counts.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return Math.round(value * 100) / 100;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100;
}

async function loadDataset<T>(
  availability: Record<string, AnalyticsDatasetStatus>,
  key: string,
  load: () => Promise<T[]>,
): Promise<T[]> {
  try {
    const rows = await load();
    availability[key] = "available";
    return rows;
  } catch {
    availability[key] = "unavailable";
    return [];
  }
}

async function loadGa4(
  principal: Principal,
  range: ResolvedAnalyticsRange,
  deps: AnalyticsServiceDeps,
): Promise<Ga4Analytics> {
  const config = deps.ga4Config ?? ga4ConfigFromEnv(tryGetServerEnv());
  const base: Ga4Analytics = {
    status: "not_configured",
    propertyId: config.propertyId || null,
    startDate: range.startDate,
    endDate: range.endDate,
    totalSessions: null,
    organicSessions: null,
    googleOrganicSessions: null,
    note: "GA4 sessions are website visits and are not the same as Search Console clicks or CRM enquiries.",
  };
  if (!config.enabled || !config.propertyId) return base;

  try {
    const propertyId = normalizeGa4PropertyId(config.propertyId);
    const client = deps.ga4Client ?? getGa4Client();
    const report = await client.runReport(propertyId, {
      startDate: range.startDate,
      endDate: range.endDate,
      dimensions: ["sessionDefaultChannelGroup", "sessionSource"],
      metrics: ["sessions"],
      limit: 10_000,
      offset: 0,
    });

    let total = 0;
    let organic = 0;
    let googleOrganic = 0;
    for (const row of report.rows) {
      const sessions = row.metrics[0] ?? 0;
      total += sessions;
      const channel = normalizeAnalyticsFilter(row.dimensions[0]);
      const source = normalizeAnalyticsFilter(row.dimensions[1]);
      if (channel === "organic search") {
        organic += sessions;
        if (source === "google") googleOrganic += sessions;
      }
    }
    void principal;
    return {
      ...base,
      status: "available",
      propertyId,
      totalSessions: total,
      organicSessions: organic,
      googleOrganicSessions: googleOrganic,
    };
  } catch {
    return {
      ...base,
      status: "unavailable",
      note: "GA4 data is unavailable for this range. Check the property ID and service-account access.",
    };
  }
}

export async function getAnalyticsDashboard(
  principal: Principal,
  rawFilters: unknown,
  deps: AnalyticsServiceDeps = {},
): Promise<AnalyticsDashboard> {
  assertPermission(principal, "analytics:read");
  const filters = analyticsFiltersSchema.parse(rawFilters);
  const now = deps.now ?? Date.now;
  const nowMs = now();
  const range = resolveAnalyticsRange(filters, nowMs);
  const scope = analyticsScope(principal);
  const scopeKey = scope.kind === "assigned" ? `${principal.role}:${scope.userId}` : `${principal.role}:all`;
  const cache = deps.cache ?? defaultCache;
  const cacheTtlMs = deps.cacheTtlMs ?? 60_000;
  const cacheKey = `${scopeKey}:${JSON.stringify(filters)}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) return cached.value;

  const availability: Record<string, AnalyticsDatasetStatus> = {};
  const leadsRepo = deps.leads ?? createLeadsRepository();
  const followupsRepo = deps.followups ?? createFollowupsRepository();
  const appointmentsRepo = deps.appointments ?? createAppointmentsRepository();
  const productsRepo = deps.products ?? createProductsRepository();
  const brandsRepo = deps.brands ?? createBrandsRepository();
  const usersRepo = deps.users ?? createUsersRepository();

  const [allLeadsRaw, followupsRaw, appointmentsRaw, productsRaw, brandsRaw, usersRaw] = await Promise.all([
    loadDataset<LeadRow>(availability, "leads", () => leadsRepo.list()),
    loadDataset<FollowupRow>(availability, "followups", () => followupsRepo.list()),
    loadDataset<AppointmentRow>(availability, "appointments", () => appointmentsRepo.list()),
    loadDataset<ProductRow>(availability, "products", () => productsRepo.list()),
    loadDataset<BrandRow>(availability, "brands", () => brandsRepo.list()),
    loadDataset<UserRow>(availability, "users", () => usersRepo.list()),
  ]);
  const activities = await loadDataset<LeadActivityRow>(availability, "activities", async () => {
    const table = deps.activities ?? getLeadTables().activities;
    return table.list();
  });

  const scopedLeads = allLeadsRaw.filter((lead) => !lead.archived_at && inAnalyticsScope(principal, lead));
  const leadById = new Map(scopedLeads.map((lead) => [lead.lead_id, lead]));
  const productsById = new Map(productsRaw.filter((product) => !product.archived_at).map((product) => [product.product_id, product]));
  const productsByNormalizedName = new Map<string, ProductRow>();
  for (const product of productsById.values()) {
    productsByNormalizedName.set(normalizeAnalyticsFilter(product.product_name), product);
    if (product.slug) productsByNormalizedName.set(normalizeAnalyticsFilter(product.slug), product);
  }
  const brandNameById = new Map(brandsRaw.map((brand) => [brand.brand_id, brand.brand_name]));
  const userNameById = new Map(usersRaw.filter((user) => !user.archived_at).map((user) => [user.user_id, user.name]));

  const resolvedByLeadId = new Map<string, ResolvedProduct | null>();
  for (const lead of scopedLeads) {
    resolvedByLeadId.set(lead.lead_id, resolveLeadProduct(lead, productsById, productsByNormalizedName, brandNameById));
  }

  const attributeLeads = scopedLeads.filter((lead) =>
    leadMatchesAttributes(lead, filters, resolvedByLeadId.get(lead.lead_id) ?? null),
  );
  const attributeLeadIds = new Set(attributeLeads.map((lead) => lead.lead_id));

  const inRange = (value: string | undefined, start: string, end: string) => {
    const key = istDateKey(value ?? "");
    return key >= start && key <= end;
  };

  const cohort = attributeLeads.filter((lead) => inRange(lead.created_at, range.startDate, range.endDate));
  const previousCohort = attributeLeads.filter((lead) =>
    inRange(lead.created_at, range.previousStartDate, range.previousEndDate),
  );

  const validAppointments = appointmentsRaw.filter((appointment) => !appointment.archived_at);
  const bookedStatuses = new Set(["scheduled", "confirmed", "completed", "rescheduled"]);
  const appointmentMatches = (appointment: AppointmentRow, start: string, end: string) => {
    if (!bookedStatuses.has(appointment.status)) return false;
    if (!inRange(appointment.appointment_date, start, end)) return false;
    if (!appointment.lead_id) return false;
    return attributeLeadIds.has(appointment.lead_id);
  };
  const appointmentsInRange = validAppointments.filter((appointment) =>
    appointmentMatches(appointment, range.startDate, range.endDate),
  );
  const previousAppointments = validAppointments.filter((appointment) =>
    appointmentMatches(appointment, range.previousStartDate, range.previousEndDate),
  );

  const leadMetrics = buildLeadMetrics(cohort, appointmentsInRange);
  const previousMetrics = buildLeadMetrics(previousCohort, previousAppointments);
  const comparison: MetricComparison = {
    totalEnquiries: metricDelta(leadMetrics.totalEnquiries, previousMetrics.totalEnquiries),
    newEnquiries: metricDelta(leadMetrics.newEnquiries, previousMetrics.newEnquiries),
    contactedLeads: metricDelta(leadMetrics.contactedLeads, previousMetrics.contactedLeads),
    interestedLeads: metricDelta(leadMetrics.interestedLeads, previousMetrics.interestedLeads),
    appointmentBookings: metricDelta(leadMetrics.appointmentBookings, previousMetrics.appointmentBookings),
    productDemonstrations: metricDelta(leadMetrics.productDemonstrations, previousMetrics.productDemonstrations),
    convertedLeads: metricDelta(leadMetrics.convertedLeads, previousMetrics.convertedLeads),
    lostLeads: metricDelta(leadMetrics.lostLeads, previousMetrics.lostLeads),
    conversionRate: metricDelta(leadMetrics.conversionRate, previousMetrics.conversionRate),
  };

  const dailyTrend: DailyPoint[] = enumerateDateKeys(range.startDate, range.endDate).map((date) => {
    const dayLeads = cohort.filter((lead) => istDateKey(lead.created_at) === date);
    return {
      date,
      label: date.slice(5),
      enquiries: dayLeads.length,
      converted: dayLeads.filter((lead) => lead.status === "converted").length,
    };
  });

  const pipelineStatuses = [
    "new",
    "callback_pending",
    "contacted",
    "interested",
    "consultation_scheduled",
    "product_demonstration",
    "converted",
    "not_interested",
    "invalid_number",
  ];
  const pipeline: PipelinePoint[] = pipelineStatuses.map((key) => ({
    key,
    label: PIPELINE_LABELS[key] ?? key,
    count: cohort.filter((lead) => lead.status === key).length,
  }));

  function geographyFor(getName: (lead: LeadRow) => string | undefined): GeographyPoint[] {
    const map = new Map<string, { enquiries: number; converted: number }>();
    for (const lead of cohort) {
      const name = getName(lead)?.trim();
      if (!name) continue;
      const current = map.get(name) ?? { enquiries: 0, converted: 0 };
      current.enquiries += 1;
      if (lead.status === "converted") current.converted += 1;
      map.set(name, current);
    }
    const appointmentCounts = groupCounts(appointmentsInRange, (appointment) => {
      const lead = appointment.lead_id ? leadById.get(appointment.lead_id) : undefined;
      return getName(lead ?? ({} as LeadRow)) ?? appointment.location;
    });
    return [...map.entries()]
      .map(([name, values]) => ({
        name,
        enquiries: values.enquiries,
        converted: values.converted,
        conversionRate: percentage(values.converted, values.enquiries),
        appointments: getName(cohort.find((lead) => getName(lead)?.trim() === name) ?? ({} as LeadRow))
          ? appointmentCounts.get(name) ?? 0
          : 0,
      }))
      .sort((a, b) => b.enquiries - a.enquiries || a.name.localeCompare(b.name))
      .slice(0, 12);
  }

  const byState = geographyFor((lead) => lead.state);
  const byCity = geographyFor((lead) => lead.city);
  const conversionByCity = [...byCity].sort((a, b) => b.enquiries - a.enquiries).slice(0, 12);

  const appointmentsByCity = distributionFromCounts(
    groupCounts(appointmentsInRange, (appointment) => {
      const lead = appointment.lead_id ? leadById.get(appointment.lead_id) : undefined;
      return lead?.city?.trim() || appointment.location?.trim() || null;
    }),
    12,
  );

  const salesByLocationMap = new Map<string, GeographyPoint & { state: string | null; salespersonCounts: Map<string, number> }>();
  for (const lead of cohort) {
    const city = lead.city?.trim();
    if (!city) continue;
    const key = normalizeAnalyticsFilter(city);
    const current = salesByLocationMap.get(key) ?? {
      name: city,
      enquiries: 0,
      converted: 0,
      conversionRate: null,
      appointments: 0,
      state: lead.state?.trim() || null,
      salespersonCounts: new Map<string, number>(),
    };
    current.enquiries += 1;
    if (lead.status === "converted") current.converted += 1;
    if (lead.assigned_to) current.salespersonCounts.set(lead.assigned_to, (current.salespersonCounts.get(lead.assigned_to) ?? 0) + 1);
    salesByLocationMap.set(key, current);
  }
  for (const appointment of appointmentsInRange) {
    const lead = appointment.lead_id ? leadById.get(appointment.lead_id) : undefined;
    const city = lead?.city?.trim() || appointment.location?.trim();
    if (!city) continue;
    const key = normalizeAnalyticsFilter(city);
    const current = salesByLocationMap.get(key);
    if (current) current.appointments += 1;
  }
  const salesByLocation = [...salesByLocationMap.values()]
    .map((point) => {
      const topEntry = [...point.salespersonCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      return {
        city: point.name,
        state: point.state,
        enquiries: point.enquiries,
        converted: point.converted,
        conversionRate: percentage(point.converted, point.enquiries),
        appointments: point.appointments,
        topSalesperson: topEntry ? userNameById.get(topEntry[0]) ?? topEntry[0] : null,
      };
    })
    .sort((a, b) => b.enquiries - a.enquiries)
    .slice(0, 12);

  const productMap = new Map<string, ProductPoint>();
  const brandMap = new Map<string, BrandPoint>();
  for (const lead of cohort) {
    const resolved = resolvedByLeadId.get(lead.lead_id);
    if (!resolved) continue;
    const converted = lead.status === "converted" ? 1 : 0;
    const current = productMap.get(resolved.key) ?? {
      key: resolved.key,
      label: resolved.label,
      brand: resolved.brand,
      enquiries: 0,
      converted: 0,
      conversionRate: null,
      revenue: null,
      revenueStatus: "not_recorded" as const,
    };
    current.enquiries += 1;
    current.converted += converted;
    productMap.set(resolved.key, current);

    if (resolved.brand) {
      const brand = brandMap.get(resolved.brand) ?? {
        name: resolved.brand,
        enquiries: 0,
        converted: 0,
        conversionRate: null,
      };
      brand.enquiries += 1;
      brand.converted += converted;
      brandMap.set(resolved.brand, brand);
    }
  }
  const byProduct = [...productMap.values()]
    .map((point) => ({ ...point, conversionRate: percentage(point.converted, point.enquiries) }))
    .sort((a, b) => b.enquiries - a.enquiries || a.label.localeCompare(b.label))
    .slice(0, 12);
  const byBrand = [...brandMap.values()]
    .map((point) => ({ ...point, conversionRate: percentage(point.converted, point.enquiries) }))
    .sort((a, b) => b.enquiries - a.enquiries || a.name.localeCompare(b.name))
    .slice(0, 12);

  const validFollowups = followupsRaw.filter((followup) => !followup.archived_at);
  const cohortFollowups = validFollowups.filter(
    (followup) => followup.lead_id !== undefined && attributeLeadIds.has(followup.lead_id),
  );
  const pendingFollowups = cohortFollowups.filter((followup) => followup.status === "pending");
  const overdueFollowups = pendingFollowups.filter((followup) => timestamp(followup.due_date) < nowMs);

  const responseMsByLead = new Map<string, number>();
  const activitiesByLead = new Map<string, LeadActivityRow[]>();
  for (const activity of activities) {
    if (!activity.lead_id || !attributeLeadIds.has(activity.lead_id)) continue;
    const list = activitiesByLead.get(activity.lead_id) ?? [];
    list.push(activity);
    activitiesByLead.set(activity.lead_id, list);
  }
  for (const lead of cohort) {
    const created = timestamp(lead.created_at);
    if (!Number.isFinite(created)) continue;
    const leadActivities = (activitiesByLead.get(lead.lead_id) ?? [])
      .filter((activity) => {
        const at = timestamp(activity.created_at);
        const type = normalizeAnalyticsFilter(activity.activity_type);
        const direction = normalizeAnalyticsFilter(activity.direction);
        return (
          Number.isFinite(at) &&
          at >= created &&
          (direction === "outbound" || type === "call" || type === "callback")
        );
      })
      .sort((a, b) => timestamp(a.created_at) - timestamp(b.created_at));
    const firstAt = leadActivities.length > 0 ? timestamp(leadActivities[0]!.created_at) : timestamp(lead.last_contacted_at);
    if (Number.isFinite(firstAt) && firstAt >= created) {
      responseMsByLead.set(lead.lead_id, firstAt - created);
    }
  }

  const salespersonMap = new Map<string, SalespersonPoint>();
  const allResponseHours: number[] = [];
  function salespersonPoint(id: string | undefined): SalespersonPoint {
    const key = id?.trim() || "unassigned";
    const existing = salespersonMap.get(key);
    if (existing) return existing;
    const point: SalespersonPoint = {
      id: key,
      name: key === "unassigned" ? "Unassigned" : userNameById.get(key) ?? key,
      enquiries: 0,
      newEnquiries: 0,
      contactedLeads: 0,
      interestedLeads: 0,
      appointments: 0,
      demonstrations: 0,
      converted: 0,
      lost: 0,
      conversionRate: null,
      pendingFollowups: 0,
      overdueFollowups: 0,
      averageResponseHours: null,
      medianResponseHours: null,
      responseSampleCount: 0,
    };
    salespersonMap.set(key, point);
    return point;
  }

  const responseHoursBySalesperson = new Map<string, number[]>();
  for (const lead of cohort) {
    const point = salespersonPoint(lead.assigned_to);
    point.enquiries += 1;
    if (lead.status === "new" || lead.status === "callback_pending") point.newEnquiries += 1;
    if (lead.status === "contacted") point.contactedLeads += 1;
    if (CONTACTED_STATUSES.has(lead.status) && lead.status !== "contacted") {
      // ContactedLeads above remains the exact contacted stage; later stages are visible in pipeline.
    }
    if (lead.status === "interested") point.interestedLeads += 1;
    if (lead.status === "converted") point.converted += 1;
    if (LOST_STATUSES.has(lead.status)) point.lost += 1;
    const responseMs = responseMsByLead.get(lead.lead_id);
    if (responseMs !== undefined) {
      const hours = responseMs / (1000 * 60 * 60);
      allResponseHours.push(hours);
      const list = responseHoursBySalesperson.get(point.id) ?? [];
      list.push(hours);
      responseHoursBySalesperson.set(point.id, list);
    }
  }
  for (const appointment of appointmentsInRange) {
    const lead = appointment.lead_id ? leadById.get(appointment.lead_id) : undefined;
    const point = salespersonPoint(lead?.assigned_to);
    point.appointments += 1;
    if (appointment.appointment_type === "demo") point.demonstrations += 1;
  }
  for (const followup of pendingFollowups) {
    salespersonPoint(followup.assigned_to).pendingFollowups += 1;
  }
  for (const followup of overdueFollowups) {
    salespersonPoint(followup.assigned_to).overdueFollowups += 1;
  }
  const bySalesperson = [...salespersonMap.values()]
    .map((point) => {
      const hours = responseHoursBySalesperson.get(point.id) ?? [];
      return {
        ...point,
        conversionRate: percentage(point.converted, point.enquiries),
        averageResponseHours: average(hours),
        medianResponseHours: median(hours),
        responseSampleCount: hours.length,
      };
    })
    .sort((a, b) => b.enquiries - a.enquiries || a.name.localeCompare(b.name));

  const lostReasons = distributionFromCounts(
    groupCounts(
      cohort.filter((lead) => LOST_STATUSES.has(lead.status)),
      (lead) => lead.lost_reason?.trim() || "Not recorded",
    ),
    10,
  );

  const organicCohort = cohort.filter((lead) => normalizeAnalyticsFilter(lead.source) === "organic search" || normalizeAnalyticsFilter(lead.source) === "organic_search");
  const crmOrganicConverted = organicCohort.filter((lead) => lead.status === "converted").length;

  const ga4 = await loadGa4(principal, range, deps);

  const productOptionsMap = new Map<string, { value: string; label: string }>();
  for (const lead of scopedLeads) {
    const resolved = resolvedByLeadId.get(lead.lead_id);
    if (!resolved) continue;
    const value = resolved.productId ? `id:${resolved.productId}` : `text:${normalizeAnalyticsFilter(resolved.label)}`;
    if (!productOptionsMap.has(value)) productOptionsMap.set(value, { value, label: resolved.label });
  }

  const dashboard: AnalyticsDashboard = {
    generatedAt: new Date(nowMs).toISOString(),
    filters,
    range,
    scopeLabel:
      scope.kind === "assigned" ? "Your assigned enquiries only" : "All authorised enquiries",
    leadMetrics,
    comparison,
    dailyTrend,
    leadSources: distributionFromCounts(groupCounts(cohort, (lead) => lead.source), 10),
    pipeline,
    geography: {
      byState,
      byCity,
      conversionByCity,
      appointmentsByCity,
      salesByLocation,
    },
    products: {
      byProduct,
      byBrand,
      revenueStatus: "not_recorded",
      revenueNote: "No actual sale amount is recorded in the application data, so revenue is not estimated from catalogue prices.",
    },
    sales: {
      bySalesperson,
      lostReasons,
      pendingFollowups: pendingFollowups.length,
      overdueFollowups: overdueFollowups.length,
      averageResponseHours: average(allResponseHours),
      medianResponseHours: median(allResponseHours),
      responseSampleCount: allResponseHours.length,
      revenue: null,
      revenueStatus: "not_recorded",
    },
    organic: {
      ga4,
      crmOrganicEnquiries: organicCohort.length,
      crmOrganicConverted,
      crmOrganicConversionRate: percentage(crmOrganicConverted, organicCohort.length),
    },
    filterOptions: {
      states: [...new Set(scopedLeads.map((lead) => lead.state?.trim()).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b)),
      cities: [...new Set(scopedLeads.map((lead) => lead.city?.trim()).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b)),
      sources: [...new Set(scopedLeads.map((lead) => lead.source?.trim()).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b)),
      products: [...productOptionsMap.values()].sort((a, b) => a.label.localeCompare(b.label)),
      salespeople: [
        ...usersRaw
          .filter((user) => !user.archived_at && user.status === "active" && ["sales_executive", "sales_manager", "super_admin"].includes(user.role))
          .map((user) => ({ id: user.user_id, name: user.name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      ],
    },
    dataQuality: {
      totalScopedLeads: scopedLeads.length,
      missingState: cohort.filter((lead) => !lead.state?.trim()).length,
      missingCity: cohort.filter((lead) => !lead.city?.trim()).length,
      missingProduct: cohort.filter((lead) => !resolvedByLeadId.get(lead.lead_id)).length,
      unassignedLeads: cohort.filter((lead) => !lead.assigned_to?.trim()).length,
      invalidCreatedDates: cohort.filter((lead) => !Number.isFinite(timestamp(lead.created_at))).length,
    },
    availability,
  };

  if (cacheTtlMs > 0) {
    cache.set(cacheKey, { expiresAt: nowMs + cacheTtlMs, value: dashboard });
  }
  return dashboard;
}

export function assertAnalyticsExport(principal: Principal): void {
  assertPermission(principal, "analytics:export");
}

export async function getAnalyticsExportDashboard(
  principal: Principal,
  rawFilters: unknown,
  deps: AnalyticsServiceDeps = {},
): Promise<AnalyticsDashboard> {
  assertAnalyticsExport(principal);
  return getAnalyticsDashboard(principal, rawFilters, deps);
}

export function validateAnalyticsFilters(rawFilters: unknown): AnalyticsFiltersInput {
  return analyticsFiltersSchema.parse(rawFilters);
}

export function resolveAnalyticsRangeForFilters(rawFilters: unknown, nowMs = Date.now()): ResolvedAnalyticsRange {
  return resolveAnalyticsRange(analyticsFiltersSchema.parse(rawFilters), nowMs);
}

export { ValidationError };
