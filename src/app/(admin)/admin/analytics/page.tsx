import type { Metadata } from "next";
import Link from "next/link";

import { AnalyticsBarChart, AnalyticsTrendChart } from "@/components/admin/analytics-charts";
import { DistributionPieChart } from "@/components/admin/dashboard-charts";
import { PageHeader } from "@/components/admin/page-header";
import { StatCard } from "@/components/admin/stat-card";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { flattenSearchParams } from "@/features/admin/search-params";
import {
  ANALYTICS_RANGE_LABELS,
  ANALYTICS_RANGE_PRESETS,
  analyticsFiltersSchema,
} from "@/features/analytics/analytics.schema";
import { getAnalyticsDashboard, type AnalyticsDashboard } from "@/features/analytics/analytics.service";
import { requirePagePermission } from "@/features/auth/session.server";
import { can } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Analytics",
};

function formatValue(value: number | null, suffix = ""): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toLocaleString("en-IN")}${suffix}`;
}

function deltaHint(current: number | null, previous: number | null): string {
  if (current === null || previous === null) return "No previous-period comparison";
  const delta = Math.round((current - previous) * 10) / 10;
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta} vs previous period`;
}

function SectionCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function EmptyChartText({ label }: { label: string }) {
  return <p className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">{label}</p>;
}

export default async function AnalyticsPage(props: PageProps<"/admin/analytics">) {
  const user = await requirePagePermission("analytics:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);
  const parsed = analyticsFiltersSchema.safeParse(flat);
  const filters = parsed.success ? parsed.data : analyticsFiltersSchema.parse({});
  const canExport = can(user, "analytics:export");

  let dashboard: AnalyticsDashboard | undefined;
  let loadError: string | undefined;
  try {
    dashboard = await getAnalyticsDashboard(user, filters);
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Analytics could not be loaded";
  }

  const exportParams = new URLSearchParams();
  for (const [key, value] of Object.entries(flat)) {
    if (key !== "format") exportParams.set(key, value);
  }
  const csvHref = `/admin/analytics/export?${new URLSearchParams({ ...Object.fromEntries(exportParams), format: "csv" }).toString()}`;
  const xlsxHref = `/admin/analytics/export?${new URLSearchParams({ ...Object.fromEntries(exportParams), format: "xlsx" }).toString()}`;

  if (!dashboard) {
    return (
      <div className="space-y-4">
        <PageHeader title="Analytics" description="Review enquiries, pipeline, geography, products, sales activity and organic acquisition from actual application data." />
        <EmptyState
          title="Analytics could not be loaded"
          description={loadError ?? "Check the filters and try again."}
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/analytics">Reset filters</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const { leadMetrics: metrics, comparison, range, organic, sales } = dashboard;
  const leadUnavailable = dashboard.availability.leads !== "available";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        description={`Actual CRM and GA4 reporting for ${formatDate(range.startDate)} to ${formatDate(range.endDate)} (${range.preset.replaceAll("_", " ")}). ${dashboard.scopeLabel}. Updated ${formatDateTime(dashboard.generatedAt)}.`}
        actions={
          canExport ? (
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline">
                <a href={csvHref}>Export CSV</a>
              </Button>
              <Button asChild size="sm">
                <a href={xlsxHref}>Export Excel</a>
              </Button>
            </div>
          ) : undefined
        }
      />

      {!parsed.success ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Some filter values were invalid, so the default last-30-days view is shown.
        </p>
      ) : null}

      {leadUnavailable ? (
        <EmptyState
          title="CRM analytics data unavailable"
          description="The Leads worksheet could not be read. Metrics are hidden instead of showing fabricated zeros."
        />
      ) : null}

      <form method="get" className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="analytics-range">Date range</Label>
            <Select id="analytics-range" name="range" defaultValue={filters.range}>
              {ANALYTICS_RANGE_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {ANALYTICS_RANGE_LABELS[preset]}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="analytics-start">Start date</Label>
            <Input id="analytics-start" type="date" name="startDate" defaultValue={filters.startDate ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="analytics-end">End date</Label>
            <Input id="analytics-end" type="date" name="endDate" defaultValue={filters.endDate ?? ""} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="analytics-state">State</Label>
            <Select id="analytics-state" name="state" defaultValue={filters.state ?? ""}>
              <option value="">All states</option>
              {dashboard.filterOptions.states.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="analytics-city">City</Label>
            <Select id="analytics-city" name="city" defaultValue={filters.city ?? ""}>
              <option value="">All cities</option>
              {dashboard.filterOptions.cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="analytics-product">Product</Label>
            <Select id="analytics-product" name="product" defaultValue={filters.product ?? ""}>
              <option value="">All products</option>
              {dashboard.filterOptions.products.map((product) => (
                <option key={product.value} value={product.value}>
                  {product.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="analytics-source">Lead source</Label>
            <Select id="analytics-source" name="source" defaultValue={filters.source ?? ""}>
              <option value="">All sources</option>
              {dashboard.filterOptions.sources.map((source) => (
                <option key={source} value={source}>
                  {source}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="analytics-salesperson">Salesperson</Label>
            <Select id="analytics-salesperson" name="salesperson" defaultValue={filters.salesperson ?? ""}>
              <option value="">All salespeople</option>
              {dashboard.filterOptions.salespeople.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button type="submit" size="sm">
            Apply filters
          </Button>
          <Button asChild type="button" size="sm" variant="ghost">
            <Link href="/admin/analytics">Reset</Link>
          </Button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          CRM filters apply to lead-derived metrics. GA4 remains a property-level report for
          the selected date range because it does not know CRM assignment or enquiry ownership.
        </p>
      </form>

      <section aria-label="Lead metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total enquiries" value={leadUnavailable ? "—" : metrics.totalEnquiries} hint={deltaHint(comparison.totalEnquiries.current, comparison.totalEnquiries.previous)} tone="teal" />
        <StatCard label="New enquiries" value={leadUnavailable ? "—" : metrics.newEnquiries} hint={deltaHint(comparison.newEnquiries.current, comparison.newEnquiries.previous)} tone="sky" />
        <StatCard label="Callback completion" value={leadUnavailable ? "—" : formatValue(metrics.callbackCompletionRate, "%")} hint={`${metrics.callbackCompleted} contacted or progressed`} tone="emerald" />
        <StatCard label="Contacted leads" value={leadUnavailable ? "—" : metrics.contactedLeads} hint={deltaHint(comparison.contactedLeads.current, comparison.contactedLeads.previous)} />
        <StatCard label="Interested leads" value={leadUnavailable ? "—" : metrics.interestedLeads} hint={deltaHint(comparison.interestedLeads.current, comparison.interestedLeads.previous)} tone="sky" />
        <StatCard label="Appointment bookings" value={leadUnavailable ? "—" : metrics.appointmentBookings} hint={deltaHint(comparison.appointmentBookings.current, comparison.appointmentBookings.previous)} tone="amber" />
        <StatCard label="Product demonstrations" value={leadUnavailable ? "—" : metrics.productDemonstrations} hint={deltaHint(comparison.productDemonstrations.current, comparison.productDemonstrations.previous)} />
        <StatCard label="Converted leads" value={leadUnavailable ? "—" : metrics.convertedLeads} hint={deltaHint(comparison.convertedLeads.current, comparison.convertedLeads.previous)} tone="emerald" />
        <StatCard label="Lost leads" value={leadUnavailable ? "—" : metrics.lostLeads} hint={deltaHint(comparison.lostLeads.current, comparison.lostLeads.previous)} />
        <StatCard label="Conversion rate" value={leadUnavailable ? "—" : formatValue(metrics.conversionRate, "%")} hint={deltaHint(comparison.conversionRate.current, comparison.conversionRate.previous)} tone="teal" />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Enquiries trend" description="Daily CRM enquiries in the selected range (Asia/Kolkata)." className="lg:col-span-2">
          <AnalyticsTrendChart data={dashboard.dailyTrend} emptyLabel="No enquiries in the selected period" />
        </SectionCard>
        <SectionCard title="Pipeline" description="Current status of enquiries created in range.">
          <AnalyticsBarChart
            data={dashboard.pipeline}
            series={[{ key: "count", label: "Leads", color: "#0f766e" }]}
            layout="vertical"
            emptyLabel="No pipeline data in range"
            height={280}
          />
        </SectionCard>
      </div>

      <SectionCard title="Organic acquisition" description="GA4 sessions and CRM enquiries are reported separately. They are not interchangeable totals.">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="GA4 sessions" value={formatValue(organic.ga4.totalSessions)} hint={organic.ga4.status === "available" ? `GA4 property ${organic.ga4.propertyId}` : organic.ga4.note} tone="sky" />
            <StatCard label="GA4 organic sessions" value={formatValue(organic.ga4.organicSessions)} hint="GA4 Organic Search channel" tone="teal" />
            <StatCard label="GA4 Google organic sessions" value={formatValue(organic.ga4.googleOrganicSessions)} hint="Organic Search with Google source" />
            <StatCard label="CRM organic enquiries" value={leadUnavailable ? "—" : organic.crmOrganicEnquiries} hint={`Recorded source organic_search; ${formatValue(organic.crmOrganicConversionRate, "%")} converted`} tone="emerald" />
          </div>
          <p className="text-xs text-muted-foreground">{organic.ga4.note}</p>
        </div>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Leads by state" description="Recorded lead state only; blank states are excluded from the chart.">
          <AnalyticsBarChart
            data={dashboard.geography.byState}
            series={[{ key: "enquiries", label: "Enquiries" }, { key: "converted", label: "Converted", color: "#10b981" }]}
            layout="vertical"
            emptyLabel="No state recorded for these enquiries"
          />
        </SectionCard>
        <SectionCard title="Leads by city" description="Recorded lead city only; blank cities are excluded from the chart.">
          <AnalyticsBarChart
            data={dashboard.geography.byCity}
            series={[{ key: "enquiries", label: "Enquiries" }, { key: "converted", label: "Converted", color: "#10b981" }]}
            layout="vertical"
            emptyLabel="No city recorded for these enquiries"
          />
        </SectionCard>
        <SectionCard title="Conversion rate by city" description="Converted enquiries as a percentage of enquiries created in range.">
          <AnalyticsBarChart
            data={dashboard.geography.conversionByCity.map((point) => ({ ...point, conversionRate: point.conversionRate ?? 0 }))}
            series={[{ key: "conversionRate", label: "Conversion %", color: "#0284c7" }]}
            layout="vertical"
            unit="%"
            emptyLabel="No city conversion data in range"
          />
        </SectionCard>
        <SectionCard title="Appointments by city" description="Booked appointments linked to leads, grouped by recorded lead city or appointment location.">
          <AnalyticsBarChart
            data={dashboard.geography.appointmentsByCity}
            series={[{ key: "value", label: "Appointments", color: "#f59e0b" }]}
            layout="vertical"
            emptyLabel="No appointments in range"
          />
        </SectionCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Most enquired products" description="Resolved from recorded product interest and catalogue product IDs.">
          <AnalyticsBarChart
            data={dashboard.products.byProduct}
            series={[{ key: "enquiries", label: "Enquiries" }]}
            categoryKey="label"
            layout="vertical"
            emptyLabel="No product interest recorded"
          />
        </SectionCard>
        <SectionCard title="Most enquired brands" description="Brand is shown only where the product interest resolves to a catalogue product with a brand.">
          <AnalyticsBarChart
            data={dashboard.products.byBrand}
            series={[{ key: "enquiries", label: "Enquiries", color: "#8b5cf6" }]}
            layout="vertical"
            emptyLabel="No brand could be resolved from product interest"
          />
        </SectionCard>
      </div>

      <SectionCard title="Product and sales performance" description={dashboard.products.revenueNote}>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Recorded product revenue" value="Not recorded" hint="No sale amount field exists in current application data" />
            <StatCard label="Pending follow-ups" value={sales.pendingFollowups} hint="For the filtered lead cohort" tone="amber" />
            <StatCard label="Overdue follow-ups" value={sales.overdueFollowups} hint="Pending and due before now" tone="amber" />
          </div>
          {dashboard.sales.bySalesperson.length === 0 ? (
            <EmptyChartText label="No salesperson activity in the selected period" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Salesperson</TableHead>
                  <TableHead className="text-right">Enquiries</TableHead>
                  <TableHead className="text-right">Contacted</TableHead>
                  <TableHead className="text-right">Appointments</TableHead>
                  <TableHead className="text-right">Converted</TableHead>
                  <TableHead className="text-right">Conv. %</TableHead>
                  <TableHead className="text-right">Overdue</TableHead>
                  <TableHead className="text-right">Median response</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dashboard.sales.bySalesperson.map((person) => (
                  <TableRow key={person.id}>
                    <TableCell className="font-medium">{person.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{person.enquiries}</TableCell>
                    <TableCell className="text-right tabular-nums">{person.contactedLeads}</TableCell>
                    <TableCell className="text-right tabular-nums">{person.appointments}</TableCell>
                    <TableCell className="text-right tabular-nums">{person.converted}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatValue(person.conversionRate, "%")}</TableCell>
                    <TableCell className="text-right tabular-nums">{person.overdueFollowups}</TableCell>
                    <TableCell className="text-right tabular-nums">{person.medianResponseHours === null ? "—" : `${person.medianResponseHours}h`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold">Lost lead reasons</h3>
              <DistributionPieChart data={dashboard.sales.lostReasons} emptyLabel="No lost leads in range" />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Sales by location</h3>
              {dashboard.geography.salesByLocation.length === 0 ? (
                <EmptyChartText label="No location sales data in range" />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>City</TableHead>
                      <TableHead className="text-right">Enquiries</TableHead>
                      <TableHead className="text-right">Conv. %</TableHead>
                      <TableHead className="text-right">Appointments</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dashboard.geography.salesByLocation.map((row) => (
                      <TableRow key={row.city}>
                        <TableCell>{row.city}{row.state ? `, ${row.state}` : ""}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.enquiries}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatValue(row.conversionRate, "%")}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.appointments}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </div>
      </SectionCard>

      <p className="text-xs text-muted-foreground">
        Data quality in this cohort: {dashboard.dataQuality.missingCity} missing city, {dashboard.dataQuality.missingState} missing state, {dashboard.dataQuality.missingProduct} missing product interest, {dashboard.dataQuality.unassignedLeads} unassigned. Response-time sample: {sales.responseSampleCount}. Export contains aggregates only and no customer contact details.
      </p>
    </div>
  );
}
