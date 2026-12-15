import Link from "next/link";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { AssignableUser } from "@/features/users/user.service";
import { LEAD_PRIORITIES, LEAD_STATUSES } from "@/features/leads/lead.types";
import type { LeadListQuery } from "@/features/leads/lead-admin.schema";
import { humanize } from "@/lib/format";

export function LeadFilters({
  query,
  assignableUsers,
  sources,
}: {
  query: LeadListQuery;
  assignableUsers: AssignableUser[];
  sources: string[];
}) {
  return (
    <form method="get" className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="lead-q">Search</Label>
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="lead-q"
              name="q"
              defaultValue={query.q ?? ""}
              placeholder="Name, mobile, lead ID, city"
              className="pl-8"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-status">Status</Label>
          <Select id="lead-status" name="status" defaultValue={query.status ?? ""}>
            <option value="">All statuses</option>
            {LEAD_STATUSES.map((status) => (
              <option key={status} value={status}>
                {humanize(status)}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-priority">Priority</Label>
          <Select id="lead-priority" name="priority" defaultValue={query.priority ?? ""}>
            <option value="">All priorities</option>
            {LEAD_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {humanize(priority)}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-assignee">Assigned to</Label>
          <Select id="lead-assignee" name="assignedTo" defaultValue={query.assignedTo ?? ""}>
            <option value="">Anyone</option>
            {assignableUsers.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-source">Source</Label>
          <Select id="lead-source" name="source" defaultValue={query.source ?? ""}>
            <option value="">All sources</option>
            {sources.map((source) => (
              <option key={source} value={source}>
                {humanize(source)}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-state">State</Label>
          <Input id="lead-state" name="state" defaultValue={query.state ?? ""} placeholder="e.g. Karnataka" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-city">City</Label>
          <Input id="lead-city" name="city" defaultValue={query.city ?? ""} placeholder="e.g. Bengaluru" />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-from">Created from</Label>
          <Input id="lead-from" type="date" name="dateFrom" defaultValue={query.dateFrom ?? ""} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-to">Created to</Label>
          <Input id="lead-to" type="date" name="dateTo" defaultValue={query.dateTo ?? ""} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lead-page-size">Rows</Label>
          <Select id="lead-page-size" name="pageSize" defaultValue={String(query.pageSize)}>
            {[10, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm">
          Apply filters
        </Button>
        <Button asChild type="button" size="sm" variant="ghost">
          <Link href="/admin/leads">Reset</Link>
        </Button>
      </div>
    </form>
  );
}
