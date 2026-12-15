import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { requirePagePermission } from "@/features/auth/session.server";
import { listAuditEvents } from "@/lib/audit";
import { formatDateTime, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Audit logs",
};

export default async function AuditLogsPage(props: PageProps<"/admin/audit-logs">) {
  const user = await requirePagePermission("audit:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);

  let events: Awaited<ReturnType<typeof listAuditEvents>> = [];
  let unavailable = false;
  try {
    events = await listAuditEvents(user, {
      action: flat.action || undefined,
      entityType: flat.entityType || undefined,
      entityId: flat.entityId || undefined,
      outcome: flat.outcome || undefined,
      limit: flat.limit ? Number(flat.limit) : 100,
    });
  } catch {
    unavailable = true;
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Audit logs"
        description="Append-only security and operations trail. Summaries intentionally exclude passwords, tokens, and customer contact payloads."
      />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 shadow-sm">
        <div className="w-52 space-y-1.5">
          <Label htmlFor="audit-action">Action</Label>
          <Input id="audit-action" name="action" defaultValue={flat.action ?? ""} placeholder="auth.login_success" />
        </div>
        <div className="w-40 space-y-1.5">
          <Label htmlFor="audit-entity">Entity type</Label>
          <Input id="audit-entity" name="entityType" defaultValue={flat.entityType ?? ""} placeholder="lead" />
        </div>
        <div className="w-44 space-y-1.5">
          <Label htmlFor="audit-outcome">Outcome</Label>
          <Select id="audit-outcome" name="outcome" defaultValue={flat.outcome ?? ""}>
            <option value="">All outcomes</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
          </Select>
        </div>
        <Button type="submit" size="sm">
          Filter
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link href="/admin/audit-logs">Reset</Link>
        </Button>
      </form>

      <Card className="overflow-hidden">
        {unavailable ? (
          <div className="p-5">
            <EmptyState
              icon={<ScrollText aria-hidden className="size-4" />}
              title="Audit logs unavailable"
              description="The Audit_Logs worksheet could not be read. Check Sheets configuration and try again."
            />
          </div>
        ) : events.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<ScrollText aria-hidden className="size-4" />}
              title="No audit events found"
              description="Security and operational actions will appear here as they occur."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Occurred</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Entity</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="pr-5">Summary</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((event) => (
                <TableRow key={event.audit_id}>
                  <TableCell className="pl-5 text-xs whitespace-nowrap text-muted-foreground">
                    {formatDateTime(event.occurred_at)}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{event.action}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {event.actor_role ? `${humanize(event.actor_role)} · ` : ""}
                    {event.actor_id ?? "system"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {event.entity_type ? `${humanize(event.entity_type)}${event.entity_id ? ` · ${event.entity_id}` : ""}` : "—"}
                  </TableCell>
                  <TableCell className="text-xs">{humanize(event.outcome)}</TableCell>
                  <TableCell className="max-w-96 pr-5 text-sm">{event.summary}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
