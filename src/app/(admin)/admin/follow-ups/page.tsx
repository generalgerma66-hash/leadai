import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, Check, Clock, Phone } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { buildQueryHref } from "@/components/admin/pagination";
import { FollowupStatusBadge, LeadPriorityBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requirePagePermission } from "@/features/auth/session.server";
import { flattenSearchParams } from "@/features/admin/search-params";
import {
  cancelFollowupAction,
  completeFollowupAction,
  rescheduleFollowupAction,
} from "@/features/followups/followup.actions";
import {
  followupListQuerySchema,
  type FollowupListQuery,
} from "@/features/followups/followup.schema";
import {
  listFollowupLeadIndex,
  listFollowups,
} from "@/features/followups/followup.service";
import { listAssignableUsers } from "@/features/users/user.service";
import { can } from "@/lib/auth/guards";
import { formatDateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = {
  title: "Follow-ups",
};

const DEFAULT_QUERY: FollowupListQuery = followupListQuerySchema.parse({});

const TABS = [
  { key: "all", label: "All" },
  { key: "overdue", label: "Overdue" },
  { key: "today", label: "Today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
] as const;

export default async function FollowupsPage(props: PageProps<"/admin/follow-ups">) {
  const user = await requirePagePermission("followups:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);
  const parsed = followupListQuerySchema.safeParse(flat);
  const query = parsed.success ? parsed.data : DEFAULT_QUERY;
  const canWrite = can(user, "followups:write");
  const redirectTo = buildQueryHref("/admin/follow-ups", searchParams, {});

  const [followups, leadIndex, assignableUsers] = await Promise.all([
    listFollowups(user, query),
    listFollowupLeadIndex(user),
    listAssignableUsers(user),
  ]);

  const leads = new Map(leadIndex.map((entry) => [entry.leadId, entry]));
  const names = new Map(assignableUsers.map((person) => [person.id, person.name]));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Follow-ups"
        description="Every scheduled touchpoint, sorted by due date."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border bg-card p-1">
          {TABS.map((tab) => {
            const active = query.tab === tab.key;
            return (
              <Link
                key={tab.key}
                href={buildQueryHref("/admin/follow-ups", searchParams, { tab: tab.key })}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm transition-colors",
                  active
                    ? "bg-teal-700 font-medium text-white"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <form method="get" className="flex items-end gap-2">
          <input type="hidden" name="tab" value={query.tab} />
          <div className="space-y-1">
            <Label htmlFor="followup-assignee" className="text-xs">
              Assigned to
            </Label>
            <Select
              id="followup-assignee"
              name="assignedTo"
              defaultValue={query.assignedTo ?? ""}
              className="h-8 w-44"
            >
              <option value="">Anyone</option>
              {assignableUsers.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </Select>
          </div>
          <Button type="submit" size="sm" variant="outline">
            Filter
          </Button>
        </form>
      </div>

      {followups.length === 0 ? (
        <EmptyState
          icon={<CalendarClock aria-hidden className="size-4" />}
          title="Nothing scheduled here"
          description="Follow-ups you or your team schedule will appear in this list."
        />
      ) : (
        <div className="space-y-3">
          {followups.map((followup) => {
            const lead = followup.lead_id ? leads.get(followup.lead_id) : undefined;
            return (
              <Card key={followup.followup_id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {lead ? (
                          <Link
                            href={`/admin/leads/${lead.leadId}`}
                            className="font-medium hover:underline"
                          >
                            {lead.name}
                          </Link>
                        ) : (
                          <span className="font-medium">Lead unavailable</span>
                        )}
                        <FollowupStatusBadge status={followup.status} />
                        {followup.priority ? <LeadPriorityBadge priority={followup.priority} /> : null}
                      </div>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock aria-hidden className="size-3.5" />
                          {formatDateTime(followup.due_date)}
                        </span>
                        <span>{humanize(followup.channel)}</span>
                        <span>
                          Owner:{" "}
                          {followup.assigned_to
                            ? (names.get(followup.assigned_to) ?? "Unknown")
                            : "Unassigned"}
                        </span>
                        {lead ? <span>{lead.mobile}</span> : null}
                      </p>
                      {followup.notes ? <p className="text-sm">{followup.notes}</p> : null}
                      {followup.outcome ? (
                        <p className="text-xs text-muted-foreground">Outcome: {followup.outcome}</p>
                      ) : null}
                    </div>

                    {lead ? (
                      <a href={`tel:${lead.mobile}`}>
                        <Button size="sm" variant="outline">
                          <Phone aria-hidden />
                          Call
                        </Button>
                      </a>
                    ) : null}
                  </div>

                  {canWrite && followup.status === "pending" ? (
                    <div className="grid gap-3 border-t pt-3 lg:grid-cols-2">
                      <form action={completeFollowupAction} className="flex items-end gap-2">
                        <input type="hidden" name="followupId" value={followup.followup_id} />
                        <input type="hidden" name="redirectTo" value={redirectTo} />
                        <div className="flex-1 space-y-1">
                          <Label htmlFor={`outcome-${followup.followup_id}`} className="text-xs">
                            Outcome
                          </Label>
                          <Input
                            id={`outcome-${followup.followup_id}`}
                            name="outcome"
                            placeholder="e.g. Interested, call again Friday"
                            maxLength={300}
                          />
                        </div>
                        <SubmitButton size="sm" pendingLabel="Saving...">
                          <Check aria-hidden />
                          Complete
                        </SubmitButton>
                      </form>

                      <div className="flex flex-wrap items-end gap-2">
                        <form action={rescheduleFollowupAction} className="flex items-end gap-2">
                          <input type="hidden" name="followupId" value={followup.followup_id} />
                          <input type="hidden" name="redirectTo" value={redirectTo} />
                          <div className="space-y-1">
                            <Label htmlFor={`due-${followup.followup_id}`} className="text-xs">
                              Reschedule
                            </Label>
                            <Input
                              id={`due-${followup.followup_id}`}
                              type="datetime-local"
                              name="dueAt"
                              required
                              className="w-52"
                            />
                          </div>
                          <SubmitButton size="sm" variant="outline" pendingLabel="Moving...">
                            Reschedule
                          </SubmitButton>
                        </form>
                        <form action={cancelFollowupAction}>
                          <input type="hidden" name="followupId" value={followup.followup_id} />
                          <input type="hidden" name="redirectTo" value={redirectTo} />
                          <SubmitButton size="sm" variant="ghost" pendingLabel="Cancelling...">
                            Cancel
                          </SubmitButton>
                        </form>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {canWrite ? (
        <Card>
          <CardContent className="p-4">
            <details>
              <summary className="cursor-pointer text-sm font-medium">
                Schedule a follow-up from an existing lead
              </summary>
              <p className="mt-2 text-sm text-muted-foreground">
                Open a lead from the <Link href="/admin/leads" className="underline">leads list</Link>{" "}
                and use its quick actions to schedule the next follow-up.
              </p>
            </details>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
