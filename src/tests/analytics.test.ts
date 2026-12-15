import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import type { Principal } from "@/lib/auth/guards";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import type { SheetRepository } from "@/lib/google-sheets/repository";

import {
  analyticsFiltersSchema,
  resolveAnalyticsRange,
} from "@/features/analytics/analytics.schema";
import {
  exportAnalyticsReport,
  buildAnalyticsCsv,
} from "@/features/analytics/analytics.export";
import {
  getAnalyticsDashboard,
  resetAnalyticsCacheForTests,
  type AnalyticsServiceDeps,
} from "@/features/analytics/analytics.service";
import type { AppointmentRow } from "@/lib/google-sheets/appointments";
import type { BrandRow } from "@/lib/google-sheets/brands";
import type { FollowupRow } from "@/lib/google-sheets/followups";
import type { LeadActivityRow, LeadRow, LeadTable } from "@/features/leads/lead.types";
import type { ProductRow } from "@/lib/google-sheets/products";
import type { UserRow } from "@/lib/google-sheets/users";
import type { Ga4Client } from "@/lib/google/analytics";

const NOW = Date.parse("2026-12-13T10:00:00.000Z"); // 15:30 IST, 13 Dec 2026

const SUPER_ADMIN: Principal = { id: "USR_ADMIN", role: "super_admin" };
const SALES_MANAGER: Principal = { id: "USR_MANAGER", role: "sales_manager" };
const SEO_MANAGER: Principal = { id: "USR_SEO", role: "seo_manager" };
const SALES_EXECUTIVE: Principal = { id: "USR_SALES", role: "sales_executive" };
const CONTENT_EDITOR: Principal = { id: "USR_EDITOR", role: "content_editor" };

function fakeRepository<T extends object>(idKey: keyof T, seed: T[] = []) {
  const rows = [...seed];
  let listCalls = 0;
  const idOf = (row: T) => String((row as Record<string, unknown>)[idKey as string]);
  const repo = {
    rows,
    get listCalls() {
      return listCalls;
    },
    worksheet: "Test" as never,
    list: async () => {
      listCalls += 1;
      return [...rows];
    },
    findById: async (id: string) => rows.find((row) => idOf(row) === id),
    findOne: async (predicate: (row: T) => boolean) => rows.find(predicate),
    filter: async (predicate: (row: T) => boolean) => rows.filter(predicate),
    exists: async (predicate: (row: T) => boolean) => rows.some(predicate),
    findDuplicate: async (predicate: (row: T) => boolean) => rows.find(predicate),
    count: async () => rows.length,
    create: async (record: T) => {
      rows.push(record);
      return record;
    },
    createMany: async (records: T[]) => {
      rows.push(...records);
      return records;
    },
    update: async (id: string, patch: Partial<T>) => {
      const row = rows.find((item) => idOf(item) === id);
      if (!row) throw new Error(`Missing row ${id}`);
      Object.assign(row, patch);
      return row;
    },
  };
  return repo as unknown as SheetRepository<T> & { listCalls: number; rows: T[] };
}

function lead(overrides: Partial<LeadRow>): LeadRow {
  return {
    lead_id: "LEAD_X",
    submission_id: "SUB_X",
    customer_name: "Customer X",
    mobile_number: "9876543210",
    city: "Pune",
    state: "Maharashtra",
    enquiry_type: "callback",
    source: "organic_search",
    landing_page: "/",
    consent: "TRUE",
    consent_timestamp: "2026-12-13T04:00:00.000Z",
    consent_version: "2026-01",
    stage_key: "new",
    status: "callback_pending",
    priority: "normal",
    request_id: "REQ_X",
    created_at: "2026-12-13T04:00:00.000Z",
    updated_at: "2026-12-13T04:00:00.000Z",
    ...overrides,
  };
}

const LEADS: LeadRow[] = [
  lead({
    lead_id: "LEAD_1",
    customer_name: "Customer One",
    status: "converted",
    product_interest_id: "PROD_1",
    assigned_to: "USR_SALES",
    last_contacted_at: "2026-12-13T06:00:00.000Z",
  }),
  lead({
    lead_id: "LEAD_2",
    customer_name: "Customer Two",
    created_at: "2026-12-12T04:00:00.000Z",
    city: "Mumbai",
    source: "website",
    product_interest: "BrandX RIC",
    assigned_to: "USR_SALES",
  }),
  lead({
    lead_id: "LEAD_3",
    customer_name: "Customer Three",
    created_at: "2026-12-10T04:00:00.000Z",
    status: "not_interested",
    lost_reason: "Price too high",
    assigned_to: "USR_OTHER",
    last_contacted_at: "2026-12-10T05:00:00.000Z",
  }),
  lead({
    lead_id: "LEAD_4",
    customer_name: "Customer Four",
    created_at: "2026-12-01T04:00:00.000Z",
    city: undefined,
    state: undefined,
    source: "referral",
    status: "contacted",
    product_interest: "Aria RIC",
    assigned_to: "USR_SALES",
  }),
  lead({
    lead_id: "LEAD_ARCHIVED",
    created_at: "2026-12-13T04:00:00.000Z",
    status: "converted",
    archived_at: "2026-12-13T05:00:00.000Z",
  }),
];

const APPOINTMENTS: AppointmentRow[] = [
  {
    appointment_id: "APPT_1",
    lead_id: "LEAD_1",
    appointment_date: "2026-12-13T06:00:00.000Z",
    appointment_type: "demo",
    status: "completed",
    created_at: "2026-12-13T05:00:00.000Z",
    updated_at: "2026-12-13T05:00:00.000Z",
  },
  {
    appointment_id: "APPT_2",
    lead_id: "LEAD_2",
    appointment_date: "2026-12-12T06:00:00.000Z",
    appointment_type: "hearing_test",
    status: "scheduled",
    created_at: "2026-12-12T05:00:00.000Z",
    updated_at: "2026-12-12T05:00:00.000Z",
  },
  {
    appointment_id: "APPT_3",
    lead_id: "LEAD_3",
    appointment_date: "2026-12-12T07:00:00.000Z",
    appointment_type: "demo",
    status: "cancelled",
    created_at: "2026-12-12T05:00:00.000Z",
    updated_at: "2026-12-12T05:00:00.000Z",
  },
];

const FOLLOWUPS: FollowupRow[] = [
  {
    followup_id: "FUP_1",
    lead_id: "LEAD_1",
    assigned_to: "USR_SALES",
    due_date: "2026-12-12T04:00:00.000Z",
    status: "pending",
    created_at: "2026-12-13T04:00:00.000Z",
    updated_at: "2026-12-13T04:00:00.000Z",
  },
  {
    followup_id: "FUP_2",
    lead_id: "LEAD_2",
    assigned_to: "USR_SALES",
    due_date: "2026-12-20T04:00:00.000Z",
    status: "pending",
    created_at: "2026-12-12T04:00:00.000Z",
    updated_at: "2026-12-12T04:00:00.000Z",
  },
  {
    followup_id: "FUP_3",
    lead_id: "LEAD_3",
    assigned_to: "USR_OTHER",
    due_date: "2026-12-11T04:00:00.000Z",
    status: "completed",
    created_at: "2026-12-10T04:00:00.000Z",
    updated_at: "2026-12-10T05:00:00.000Z",
  },
];

const ACTIVITIES: LeadActivityRow[] = [
  {
    activity_id: "ACT_1",
    lead_id: "LEAD_1",
    activity_type: "call",
    direction: "outbound",
    description: "Called customer",
    performed_by: "USR_SALES",
    created_at: "2026-12-13T06:00:00.000Z",
  },
  {
    activity_id: "ACT_2",
    lead_id: "LEAD_3",
    activity_type: "call",
    description: "Called customer",
    performed_by: "USR_OTHER",
    created_at: "2026-12-10T05:00:00.000Z",
  },
];

const PRODUCTS: ProductRow[] = [
  {
    product_id: "PROD_1",
    product_name: "Aria RIC",
    slug: "aria-ric",
    brand_id: "BRAND_1",
    price: 20000,
    status: "published",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
];

const BRANDS: BrandRow[] = [
  {
    brand_id: "BRAND_1",
    brand_name: "Aria",
    slug: "aria",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
];

const USERS: UserRow[] = [
  {
    user_id: "USR_SALES",
    name: "Sales Person",
    email: "sales@example.com",
    role: "sales_executive",
    password_hash: "x",
    status: "active",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    user_id: "USR_OTHER",
    name: "Other Person",
    email: "other@example.com",
    role: "sales_executive",
    password_hash: "x",
    status: "active",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
];

const ga4Client: Ga4Client = {
  runReport: async () => ({
    dimensionNames: ["sessionDefaultChannelGroup", "sessionSource"],
    metricNames: ["sessions"],
    rows: [
      { dimensions: ["Organic Search", "google"], metrics: [10] },
      { dimensions: ["Organic Search", "bing"], metrics: [2] },
      { dimensions: ["Direct", "(direct)"], metrics: [5] },
    ],
    rowCount: 3,
  }),
};

function makeDeps(overrides: Partial<AnalyticsServiceDeps> = {}): AnalyticsServiceDeps {
  resetAnalyticsCacheForTests();
  return {
    leads: fakeRepository<LeadRow>("lead_id", LEADS),
    followups: fakeRepository<FollowupRow>("followup_id", FOLLOWUPS),
    appointments: fakeRepository<AppointmentRow>("appointment_id", APPOINTMENTS),
    activities: { list: async () => [...ACTIVITIES] } as LeadTable<LeadActivityRow>,
    products: fakeRepository<ProductRow>("product_id", PRODUCTS),
    brands: fakeRepository<BrandRow>("brand_id", BRANDS),
    users: fakeRepository<UserRow>("user_id", USERS),
    ga4Client,
    ga4Config: { enabled: true, propertyId: "123456789", cacheTtlMs: 60_000 },
    now: () => NOW,
    cache: new Map(),
    cacheTtlMs: 60_000,
    ...overrides,
  };
}

describe("analytics date filters", () => {
  it("defaults to the last 30 days", () => {
    expect(analyticsFiltersSchema.parse({}).range).toBe("last_30_days");
  });

  it("resolves presets in Asia/Kolkata", () => {
    expect(resolveAnalyticsRange({ range: "today" }, NOW)).toMatchObject({
      startDate: "2026-12-13",
      endDate: "2026-12-13",
      days: 1,
    });
    expect(resolveAnalyticsRange({ range: "yesterday" }, NOW)).toMatchObject({
      startDate: "2026-12-12",
      endDate: "2026-12-12",
    });
    expect(resolveAnalyticsRange({ range: "last_7_days" }, NOW)).toMatchObject({
      startDate: "2026-12-07",
      endDate: "2026-12-13",
      previousStartDate: "2026-11-30",
      previousEndDate: "2026-12-06",
      days: 7,
    });
    expect(resolveAnalyticsRange({ range: "last_30_days" }, NOW)).toMatchObject({
      startDate: "2026-11-14",
      endDate: "2026-12-13",
    });
    expect(resolveAnalyticsRange({ range: "last_90_days" }, NOW)).toMatchObject({
      startDate: "2026-09-15",
      endDate: "2026-12-13",
      days: 90,
    });
  });

  it("validates custom ranges", () => {
    expect(
      resolveAnalyticsRange(
        { range: "custom", startDate: "2026-12-01", endDate: "2026-12-03" },
        NOW,
      ),
    ).toMatchObject({ startDate: "2026-12-01", endDate: "2026-12-03", days: 3 });

    expect(() => resolveAnalyticsRange({ range: "custom" }, NOW)).toThrow(ValidationError);
    expect(() =>
      resolveAnalyticsRange(
        { range: "custom", startDate: "2026-12-03", endDate: "2026-12-01" },
        NOW,
      ),
    ).toThrow(ValidationError);
    expect(() =>
      resolveAnalyticsRange(
        { range: "custom", startDate: "2026-12-01", endDate: "2026-12-20" },
        NOW,
      ),
    ).toThrow(ValidationError);
  });
});

describe("analytics calculations", () => {
  it("computes lead, geography, product and sales metrics from actual rows", async () => {
    const dashboard = await getAnalyticsDashboard(SUPER_ADMIN, { range: "last_7_days" }, makeDeps());

    expect(dashboard.leadMetrics).toMatchObject({
      totalEnquiries: 3,
      newEnquiries: 1,
      pendingCallbacks: 1,
      callbackCompleted: 2,
      callbackCompletionRate: 66.7,
      contactedLeads: 0,
      interestedLeads: 0,
      appointmentBookings: 2,
      productDemonstrations: 1,
      convertedLeads: 1,
      lostLeads: 1,
      conversionRate: 33.3,
    });

    expect(dashboard.geography.byCity[0]).toMatchObject({
      name: "Pune",
      enquiries: 2,
      converted: 1,
      conversionRate: 50,
      appointments: 1,
    });
    expect(dashboard.products.byProduct).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Aria RIC",
          brand: "Aria",
          enquiries: 1,
          converted: 1,
          revenue: null,
          revenueStatus: "not_recorded",
        }),
        expect.objectContaining({ label: "BrandX RIC", brand: null, enquiries: 1 }),
      ]),
    );
    expect(dashboard.products.byBrand).toEqual([
      expect.objectContaining({ name: "Aria", enquiries: 1, converted: 1 }),
    ]);
    expect(dashboard.sales.bySalesperson).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "USR_SALES",
          name: "Sales Person",
          enquiries: 2,
          converted: 1,
          pendingFollowups: 2,
          overdueFollowups: 1,
          averageResponseHours: 2,
          responseSampleCount: 1,
        }),
        expect.objectContaining({ id: "USR_OTHER", lost: 1, averageResponseHours: 1 }),
      ]),
    );
    expect(dashboard.sales.averageResponseHours).toBe(1.5);
    expect(dashboard.sales.lostReasons[0]).toMatchObject({ name: "Price too high", value: 1 });
  });

  it("applies state, product and salesperson filters", async () => {
    const byProduct = await getAnalyticsDashboard(
      SALES_MANAGER,
      { range: "last_30_days", product: "id:PROD_1" },
      makeDeps(),
    );
    expect(byProduct.leadMetrics.totalEnquiries).toBe(2);
    expect(byProduct.leadMetrics.convertedLeads).toBe(1);

    const bySalesperson = await getAnalyticsDashboard(
      SALES_MANAGER,
      { range: "last_30_days", salesperson: "USR_OTHER" },
      makeDeps(),
    );
    expect(bySalesperson.leadMetrics.totalEnquiries).toBe(1);
    expect(bySalesperson.leadMetrics.lostLeads).toBe(1);
  });

  it("keeps GA4, Search Console and CRM organic metrics separate", async () => {
    const dashboard = await getAnalyticsDashboard(SUPER_ADMIN, { range: "last_7_days" }, makeDeps());

    expect(dashboard.organic.ga4).toMatchObject({
      status: "available",
      totalSessions: 17,
      organicSessions: 12,
      googleOrganicSessions: 10,
    });
    expect(dashboard.organic.crmOrganicEnquiries).toBe(2);
    expect(dashboard.organic.crmOrganicConversionRate).toBe(50);
  });

  it("returns empty rates instead of fabricated zeros when there is no data", async () => {
    const dashboard = await getAnalyticsDashboard(
      SUPER_ADMIN,
      { range: "last_7_days" },
      makeDeps({
        leads: fakeRepository<LeadRow>("lead_id", []),
        followups: fakeRepository<FollowupRow>("followup_id", []),
        appointments: fakeRepository<AppointmentRow>("appointment_id", []),
        activities: { list: async () => [] } as unknown as LeadTable<LeadActivityRow>,
        ga4Config: { enabled: false, propertyId: "", cacheTtlMs: 0 },
      }),
    );

    expect(dashboard.leadMetrics.totalEnquiries).toBe(0);
    expect(dashboard.leadMetrics.conversionRate).toBeNull();
    expect(dashboard.leadMetrics.callbackCompletionRate).toBeNull();
    expect(dashboard.organic.ga4.status).toBe("not_configured");
    expect(dashboard.dailyTrend).toHaveLength(7);
    expect(dashboard.dailyTrend.every((point) => point.enquiries === 0)).toBe(true);
  });

  it("caches dashboard aggregations for the same principal and filters", async () => {
    const leads = fakeRepository<LeadRow>("lead_id", LEADS);
    const deps = makeDeps({ leads });
    await getAnalyticsDashboard(SALES_MANAGER, { range: "last_7_days" }, deps);
    const callsAfterFirst = leads.listCalls;
    await getAnalyticsDashboard(SALES_MANAGER, { range: "last_7_days" }, deps);
    expect(leads.listCalls).toBe(callsAfterFirst);
  });
});

describe("analytics permissions and exports", () => {
  it("denies dashboard access to roles without analytics:read", async () => {
    await expect(
      getAnalyticsDashboard(CONTENT_EDITOR, { range: "today" }, makeDeps()),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      getAnalyticsDashboard(SALES_EXECUTIVE, { range: "today" }, makeDeps()),
    ).rejects.toThrow(ForbiddenError);
  });

  it("allows authorised aggregate CSV export without customer PII", async () => {
    const deps = makeDeps();
    const dashboard = await getAnalyticsDashboard(SALES_MANAGER, { range: "last_7_days" }, deps);
    const csv = buildAnalyticsCsv(dashboard);

    expect(csv).toContain("Total enquiries");
    expect(csv).toContain("Sales Person");
    expect(csv).not.toContain("9876543210");
    expect(csv).not.toContain("Customer One");
    expect(csv).not.toContain("Customer Two");

    const exported = await exportAnalyticsReport(
      SALES_MANAGER,
      { range: "last_7_days" },
      "csv",
      makeDeps(),
    );
    expect(exported.filename).toContain("hearlead-analytics");
    expect(exported.body).toContain("Total enquiries");
  });

  it("denies CSV and Excel exports without analytics:export", async () => {
    await expect(
      exportAnalyticsReport(CONTENT_EDITOR, { range: "today" }, "csv", makeDeps()),
    ).rejects.toThrow(ForbiddenError);
    await expect(
      exportAnalyticsReport(SALES_EXECUTIVE, { range: "today" }, "xlsx", makeDeps()),
    ).rejects.toThrow(ForbiddenError);
  });

  it("exports a real Excel workbook with aggregate sheets", async () => {
    const exported = await exportAnalyticsReport(
      SEO_MANAGER,
      { range: "last_7_days" },
      "xlsx",
      makeDeps(),
    );
    expect(exported.filename).toContain(".xlsx");
    expect(Buffer.isBuffer(exported.body)).toBe(true);

    const workbook = new ExcelJS.Workbook();
    await (workbook.xlsx.load as unknown as (data: unknown) => Promise<unknown>)(
      Buffer.from(exported.body as Uint8Array),
    );
    expect(workbook.getWorksheet("Summary")).toBeTruthy();
    expect(workbook.getWorksheet("Products")).toBeTruthy();
    expect(workbook.getWorksheet("Salespeople")).toBeTruthy();
    expect(workbook.getWorksheet("Organic")).toBeTruthy();

    const summary = workbook.getWorksheet("Summary")!;
    const values = summary
      .getSheetValues()
      .flat()
      .map((value) => String(value ?? ""));
    expect(values.join(" ")).toContain("Total enquiries");
    expect(values.join(" ")).not.toContain("9876543210");
  });
});
