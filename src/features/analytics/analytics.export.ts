import "server-only";

import ExcelJS from "exceljs";

import type { Principal } from "@/lib/auth/guards";

import {
  getAnalyticsExportDashboard,
  type AnalyticsDashboard,
  type AnalyticsServiceDeps,
} from "./analytics.service";

/**
 * Authorised aggregate exports.
 *
 * Exports contain dashboard aggregates only. They deliberately exclude customer
 * names, mobile numbers, messages, lead IDs and other row-level personal data.
 */

export type AnalyticsExportFormat = "csv" | "xlsx";

type CellValue = string | number | null | undefined;

function cellText(value: CellValue): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function escapeCsv(value: CellValue): string {
  const raw = cellText(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function csvSection(title: string, headings: string[], rows: CellValue[][]): string[] {
  return [
    escapeCsv(title),
    headings.map(escapeCsv).join(","),
    ...rows.map((row) => row.map(escapeCsv).join(",")),
    "",
  ];
}

function summaryRows(dashboard: AnalyticsDashboard): CellValue[][] {
  const metrics = dashboard.leadMetrics;
  const organic = dashboard.organic;
  return [
    ["Total enquiries", metrics.totalEnquiries, "CRM leads created in range"],
    ["New enquiries", metrics.newEnquiries, "CRM status new or callback pending"],
    ["Callback completion rate %", metrics.callbackCompletionRate, "CRM cohort with recorded contact or later stage"],
    ["Contacted leads", metrics.contactedLeads, "CRM current status contacted"],
    ["Interested leads", metrics.interestedLeads, "CRM current status interested"],
    ["Appointment bookings", metrics.appointmentBookings, "Booked appointment records in range"],
    ["Product demonstrations", metrics.productDemonstrations, "Demo appointment records in range"],
    ["Converted leads", metrics.convertedLeads, "CRM current status converted"],
    ["Lost leads", metrics.lostLeads, "CRM not interested or invalid number"],
    ["Conversion rate %", metrics.conversionRate, "Converted / total enquiries in cohort"],
    ["Pending follow-ups", dashboard.sales.pendingFollowups, "Pending follow-ups for filtered cohort"],
    ["Overdue follow-ups", dashboard.sales.overdueFollowups, "Pending follow-ups due before generation time"],
    ["Average response hours", dashboard.sales.averageResponseHours, "First recorded outbound contact after enquiry"],
    ["Median response hours", dashboard.sales.medianResponseHours, "First recorded outbound contact after enquiry"],
    ["Response sample count", dashboard.sales.responseSampleCount, "Leads with a measurable first contact"],
    ["Sales revenue", dashboard.sales.revenue, "Not recorded in application data"],
    ["GA4 sessions", organic.ga4.totalSessions, "GA4 total sessions (separate from Search Console)"],
    ["GA4 organic sessions", organic.ga4.organicSessions, "GA4 Organic Search channel sessions"],
    ["GA4 Google organic sessions", organic.ga4.googleOrganicSessions, "GA4 Organic Search from Google source"],
    ["CRM organic enquiries", organic.crmOrganicEnquiries, "CRM source recorded as organic_search"],
    ["CRM organic conversion rate %", organic.crmOrganicConversionRate, "Converted organic_search enquiries / organic_search enquiries"],
  ];
}

export function buildAnalyticsCsv(dashboard: AnalyticsDashboard): string {
  const lines: string[] = [
    ...csvSection("Summary", ["Metric", "Value", "Definition / source"], summaryRows(dashboard)),
    ...csvSection(
      "Daily trend",
      ["Date", "Enquiries", "Converted in cohort"],
      dashboard.dailyTrend.map((point) => [point.date, point.enquiries, point.converted]),
    ),
    ...csvSection(
      "Geography by state",
      ["State", "Enquiries", "Converted", "Conversion rate %", "Appointments"],
      dashboard.geography.byState.map((point) => [point.name, point.enquiries, point.converted, point.conversionRate, point.appointments]),
    ),
    ...csvSection(
      "Geography by city",
      ["City", "Enquiries", "Converted", "Conversion rate %", "Appointments"],
      dashboard.geography.byCity.map((point) => [point.name, point.enquiries, point.converted, point.conversionRate, point.appointments]),
    ),
    ...csvSection(
      "Products",
      ["Product", "Brand", "Enquiries", "Converted", "Conversion rate %", "Revenue", "Revenue status"],
      dashboard.products.byProduct.map((point) => [
        point.label,
        point.brand,
        point.enquiries,
        point.converted,
        point.conversionRate,
        point.revenue,
        point.revenueStatus,
      ]),
    ),
    ...csvSection(
      "Brands",
      ["Brand", "Enquiries", "Converted", "Conversion rate %"],
      dashboard.products.byBrand.map((point) => [point.name, point.enquiries, point.converted, point.conversionRate]),
    ),
    ...csvSection(
      "Salespeople",
      [
        "Salesperson",
        "Enquiries",
        "New",
        "Contacted",
        "Interested",
        "Appointments",
        "Demonstrations",
        "Converted",
        "Lost",
        "Conversion rate %",
        "Pending follow-ups",
        "Overdue follow-ups",
        "Average response hours",
        "Median response hours",
      ],
      dashboard.sales.bySalesperson.map((point) => [
        point.name,
        point.enquiries,
        point.newEnquiries,
        point.contactedLeads,
        point.interestedLeads,
        point.appointments,
        point.demonstrations,
        point.converted,
        point.lost,
        point.conversionRate,
        point.pendingFollowups,
        point.overdueFollowups,
        point.averageResponseHours,
        point.medianResponseHours,
      ]),
    ),
    ...csvSection(
      "Lost reasons",
      ["Reason", "Leads"],
      dashboard.sales.lostReasons.map((point) => [point.name, point.value]),
    ),
  ];

  return `\uFEFF${lines.join("\r\n")}`;
}

function addWorksheet(
  workbook: ExcelJS.Workbook,
  name: string,
  headings: string[],
  rows: CellValue[][],
): void {
  const sheet = workbook.addWorksheet(name.slice(0, 31));
  sheet.columns = headings.map((heading, index) => ({
    header: heading,
    key: `c${index}`,
    width: Math.min(42, Math.max(14, heading.length + 4)),
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE2E8F0" },
  };
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: headings.length },
  };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of rows) {
    sheet.addRow(Object.fromEntries(row.map((value, index) => [`c${index}`, value ?? null])));
  }
}

export async function buildAnalyticsXlsx(dashboard: AnalyticsDashboard): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "HearLead AI";
  workbook.created = new Date(dashboard.generatedAt);

  addWorksheet(workbook, "Summary", ["Metric", "Value", "Definition / source"], summaryRows(dashboard));
  addWorksheet(
    workbook,
    "Daily trend",
    ["Date", "Enquiries", "Converted in cohort"],
    dashboard.dailyTrend.map((point) => [point.date, point.enquiries, point.converted]),
  );
  addWorksheet(
    workbook,
    "Geography",
    ["Area type", "Name", "Enquiries", "Converted", "Conversion rate %", "Appointments"],
    [
      ...dashboard.geography.byState.map((point) => ["State", point.name, point.enquiries, point.converted, point.conversionRate, point.appointments]),
      ...dashboard.geography.byCity.map((point) => ["City", point.name, point.enquiries, point.converted, point.conversionRate, point.appointments]),
    ],
  );
  addWorksheet(
    workbook,
    "Products",
    ["Product", "Brand", "Enquiries", "Converted", "Conversion rate %", "Revenue", "Revenue status"],
    dashboard.products.byProduct.map((point) => [
      point.label,
      point.brand,
      point.enquiries,
      point.converted,
      point.conversionRate,
      point.revenue,
      point.revenueStatus,
    ]),
  );
  addWorksheet(
    workbook,
    "Salespeople",
    [
      "Salesperson",
      "Enquiries",
      "New",
      "Contacted",
      "Interested",
      "Appointments",
      "Demonstrations",
      "Converted",
      "Lost",
      "Conversion rate %",
      "Pending follow-ups",
      "Overdue follow-ups",
      "Average response hours",
      "Median response hours",
    ],
    dashboard.sales.bySalesperson.map((point) => [
      point.name,
      point.enquiries,
      point.newEnquiries,
      point.contactedLeads,
      point.interestedLeads,
      point.appointments,
      point.demonstrations,
      point.converted,
      point.lost,
      point.conversionRate,
      point.pendingFollowups,
      point.overdueFollowups,
      point.averageResponseHours,
      point.medianResponseHours,
    ]),
  );
  addWorksheet(
    workbook,
    "Organic",
    ["Source", "Metric", "Value", "Range / note"],
    [
      ["GA4", "Total sessions", dashboard.organic.ga4.totalSessions, `${dashboard.organic.ga4.startDate} to ${dashboard.organic.ga4.endDate}`],
      ["GA4", "Organic sessions", dashboard.organic.ga4.organicSessions, dashboard.organic.ga4.note],
      ["GA4", "Google organic sessions", dashboard.organic.ga4.googleOrganicSessions, dashboard.organic.ga4.note],
      ["CRM", "Organic enquiries", dashboard.organic.crmOrganicEnquiries, "Source recorded as organic_search"],
      ["CRM", "Organic conversion rate %", dashboard.organic.crmOrganicConversionRate, "Converted / organic_search enquiries"],
    ],
  );

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}

export async function exportAnalyticsReport(
  principal: Principal,
  rawFilters: unknown,
  format: AnalyticsExportFormat,
  deps: AnalyticsServiceDeps = {},
): Promise<{ filename: string; contentType: string; body: string | Buffer }> {
  const dashboard = await getAnalyticsExportDashboard(principal, rawFilters, deps);
  const stamp = dashboard.generatedAt.slice(0, 10);
  if (format === "csv") {
    return {
      filename: `hearlead-analytics-${stamp}.csv`,
      contentType: "text/csv; charset=utf-8",
      body: buildAnalyticsCsv(dashboard),
    };
  }
  return {
    filename: `hearlead-analytics-${stamp}.xlsx`,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    body: await buildAnalyticsXlsx(dashboard),
  };
}
