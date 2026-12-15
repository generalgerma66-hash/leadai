import type { Metadata } from "next";
import Link from "next/link";
import { Download, Users } from "lucide-react";

import { LeadFilters } from "@/components/admin/lead-filters";
import { PageHeader } from "@/components/admin/page-header";
import { Pagination } from "@/components/admin/pagination";
import { LeadPriorityBadge, LeadStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePagePermission } from "@/features/auth/session.server";
import {
  leadListQuerySchema,
  type LeadListQuery,
} from "@/features/leads/lead-admin.schema";
import { listLeadSources, listLeads } from "@/features/leads/lead-admin.service";
import { flattenSearchParams } from "@/features/admin/search-params";
import { listAssignableUsers } from "@/features/users/user.service";
import { can } from "@/lib/auth/guards";
import { formatDateTime, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Leads",
};

const DEFAULT_QUERY: LeadListQuery = leadListQuerySchema.parse({});

export default async function LeadsPage(props: PageProps<"/admin/leads">) {
  const user = await requirePagePermission("leads:read");
  const searchParams = await props.searchParams;
  const parsed = leadListQuerySchema.safeParse(flattenSearchParams(searchParams));
  const query = parsed.success ? parsed.data : DEFAULT_QUERY;

  const [result, sources, assignableUsers] = await Promise.all([
    listLeads(user, query),
    listLeadSources(user),
    listAssignableUsers(user),
  ]);

  const assigneeNames = new Map(assignableUsers.map((assignee) => [assignee.id, assignee.name]));
  const exportParams = new URLSearchParams();
  for (const [key, value] of Object.entries(flattenSearchParams(searchParams))) {
    if (key !== "page") exportParams.set(key, value);
  }
  const exportHref = `/admin/leads/export${exportParams.size > 0 ? `?${exportParams.toString()}` : ""}`;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leads"
        description="Every enquiry captured from the website, with full contact history."
        actions={
          can(user, "leads:export") ? (
            <Button asChild size="sm" variant="outline">
              <a href={exportHref}>
                <Download aria-hidden />
                Export CSV
              </a>
            </Button>
          ) : null
        }
      />

      {!parsed.success ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
          Some filters were invalid and have been ignored.
        </p>
      ) : null}

      <LeadFilters query={query} assignableUsers={assignableUsers} sources={sources} />

      <Card className="overflow-hidden">
        {result.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Users aria-hidden className="size-4" />}
              title="No leads match these filters"
              description="Try clearing the search or widening the date range."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href="/admin/leads">Reset filters</Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Customer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Assigned to</TableHead>
                  <TableHead>Next follow-up</TableHead>
                  <TableHead className="pr-5 text-right">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((lead) => (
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
                    <TableCell>
                      <LeadStatusBadge status={lead.status} />
                    </TableCell>
                    <TableCell>
                      <LeadPriorityBadge priority={lead.priority} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">{humanize(lead.source)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {[lead.city, lead.state].filter(Boolean).join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {lead.assigned_to ? (assigneeNames.get(lead.assigned_to) ?? "Unknown") : "Unassigned"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(lead.next_follow_up_at)}
                    </TableCell>
                    <TableCell className="pr-5 text-right text-xs text-muted-foreground">
                      {formatDateTime(lead.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pagination
              page={result.page}
              totalPages={result.totalPages}
              total={result.total}
              basePath="/admin/leads"
              searchParams={searchParams}
            />
          </>
        )}
      </Card>
    </div>
  );
}
