import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarClock, PhoneCall, Users } from "lucide-react";

import {
  DistributionBarChart,
  DistributionPieChart,
  EnquiriesTrendChart,
  PipelineBarChart,
} from "@/components/admin/dashboard-charts";
import { PageHeader } from "@/components/admin/page-header";
import { StatCard } from "@/components/admin/stat-card";
import { LeadPriorityBadge, LeadStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireAdminUser } from "@/features/auth/session.server";
import { getDashboardData } from "@/features/dashboard/dashboard.service";
import { can } from "@/lib/auth/guards";
import { formatDateTime, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Dashboard",
};

const METRIC_TONES = ["teal", "sky", "amber", "default", "teal", "sky", "emerald", "emerald"] as const;

export default async function AdminDashboardPage() {
  const user = await requireAdminUser();
  if (!can(user, "leads:read") && !can(user, "analytics:read")) {
    redirect("/admin/content/products");
  }
  const data = await getDashboardData(user);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user.name.split(" ")[0]}`}
        description={`Live pipeline snapshot · updated ${formatDateTime(data.generatedAt)}`}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/leads?status=callback_pending">
              <PhoneCall aria-hidden />
              Pending callbacks
            </Link>
          </Button>
        }
      />

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.metrics.map((metric, index) => (
          <StatCard
            key={metric.key}
            label={metric.label}
            value={metric.value}
            suffix={metric.suffix}
            tone={METRIC_TONES[index % METRIC_TONES.length]}
          />
        ))}
      </section>

      <section aria-label="Follow-up workload" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.engagement.map((metric) => (
          <StatCard
            key={metric.key}
            label={metric.label}
            value={metric.value}
            tone={metric.key === "overdue" ? "amber" : metric.key === "unassigned" ? "sky" : "default"}
          />
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Enquiries over the last 14 days</CardTitle>
            <CardDescription>New leads captured per day (Asia/Kolkata).</CardDescription>
          </CardHeader>
          <CardContent>
            <EnquiriesTrendChart data={data.enquiriesByDate} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Lead sources</CardTitle>
            <CardDescription>Where enquiries originate.</CardDescription>
          </CardHeader>
          <CardContent>
            <DistributionPieChart data={data.leadSources} emptyLabel="No lead sources yet" />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pipeline by stage</CardTitle>
            <CardDescription>Every visible lead grouped by current status.</CardDescription>
          </CardHeader>
          <CardContent>
            <PipelineBarChart data={data.pipeline} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Product interest</CardTitle>
            <CardDescription>Top products customers asked about.</CardDescription>
          </CardHeader>
          <CardContent>
            <DistributionBarChart
              data={data.productInterests}
              vertical
              emptyLabel="No product interest recorded"
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Enquiries by state</CardTitle>
            <CardDescription>Geographic spread of visible leads.</CardDescription>
          </CardHeader>
          <CardContent>
            <DistributionBarChart data={data.enquiriesByState} emptyLabel="No state data" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top cities</CardTitle>
            <CardDescription>City-level enquiry volume.</CardDescription>
          </CardHeader>
          <CardContent>
            <DistributionBarChart data={data.enquiriesByCity} vertical emptyLabel="No city data" />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div className="space-y-1">
              <CardTitle>Recent enquiries</CardTitle>
              <CardDescription>Latest leads captured from the website.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/leads">
                View all
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {data.recentLeads.length === 0 ? (
              <div className="px-5 pb-5">
                <EmptyState
                  icon={<Users aria-hidden className="size-4" />}
                  title="No enquiries yet"
                  description="New website enquiries will appear here in real time."
                />
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Customer</TableHead>
                    <TableHead>Interest</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead className="pr-5 text-right">Received</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentLeads.map((lead) => (
                    <TableRow key={lead.lead_id}>
                      <TableCell className="pl-5">
                        <Link
                          href={`/admin/leads/${lead.lead_id}`}
                          className="font-medium hover:underline"
                        >
                          {lead.customer_name}
                        </Link>
                        <p className="text-xs text-muted-foreground">{lead.mobile_number}</p>
                      </TableCell>
                      <TableCell className="max-w-40 truncate text-muted-foreground">
                        {lead.product_interest ?? humanize(lead.enquiry_type)}
                      </TableCell>
                      <TableCell>
                        <LeadStatusBadge status={lead.status} />
                      </TableCell>
                      <TableCell>
                        <LeadPriorityBadge priority={lead.priority} />
                      </TableCell>
                      <TableCell className="pr-5 text-right text-xs text-muted-foreground">
                        {formatDateTime(lead.created_at)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Pending callbacks</CardTitle>
              <CardDescription>Customers waiting for a call back.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.pendingCallbacks.length === 0 ? (
                <p className="text-sm text-muted-foreground">No callbacks pending.</p>
              ) : (
                data.pendingCallbacks.map((lead) => (
                  <Link
                    key={lead.lead_id}
                    href={`/admin/leads/${lead.lead_id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/60"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{lead.customer_name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {lead.mobile_number}
                      </span>
                    </span>
                    <PhoneCall aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div className="space-y-1">
                <CardTitle>Upcoming follow-ups</CardTitle>
                <CardDescription>Next scheduled touchpoints.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/admin/follow-ups">
                  <CalendarClock aria-hidden />
                  All
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.upcomingFollowups.length === 0 ? (
                <p className="text-sm text-muted-foreground">No follow-ups scheduled.</p>
              ) : (
                data.upcomingFollowups.map((followup) => (
                  <div key={followup.followup_id} className="rounded-lg border px-3 py-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">{followup.customer_name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatDateTime(followup.due_date)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {humanize(followup.channel)} · {followup.notes ?? "No notes"}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
