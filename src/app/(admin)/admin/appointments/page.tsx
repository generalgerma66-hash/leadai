import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { AppointmentStatusBadge } from "@/components/admin/status-badges";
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
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePagePermission } from "@/features/auth/session.server";
import { flattenSearchParams } from "@/features/admin/search-params";
import {
  cancelAppointmentAction,
  createAppointmentAction,
  setAppointmentStatusAction,
} from "@/features/appointments/appointment.actions";
import { LOCATION_TYPES } from "@/features/appointments/appointment.schema";
import {
  listAppointmentLeadIndex,
  listAppointments,
} from "@/features/appointments/appointment.service";
import { appointmentListQuerySchema } from "@/features/appointments/appointment.schema";
import { APPOINTMENT_STATUSES, APPOINTMENT_TYPES } from "@/types/domain";
import { can } from "@/lib/auth/guards";
import { formatDateTime, humanize, toDatetimeLocal } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Appointments",
};

export default async function AppointmentsPage(props: PageProps<"/admin/appointments">) {
  const user = await requirePagePermission("appointments:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);
  const parsed = appointmentListQuerySchema.safeParse(flat);
  const query = parsed.success ? parsed.data : {};

  const [appointments, leads] = await Promise.all([
    listAppointments(user, query),
    listAppointmentLeadIndex(user),
  ]);

  const leadIndex = new Map(leads.map((lead) => [lead.leadId, lead]));
  const canWrite = can(user, "appointments:write");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Appointments"
        description="Hearing tests, demos and fittings scheduled with customers."
      />

      <Card>
        <CardHeader>
          <CardTitle>Filter</CardTitle>
          <CardDescription>Narrow the schedule by status or date.</CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="appointment-status-filter">Status</Label>
              <Select id="appointment-status-filter" name="status" defaultValue={query.status ?? ""}>
                <option value="">All statuses</option>
                {APPOINTMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {humanize(status)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="appointment-from">From</Label>
              <Input id="appointment-from" type="date" name="dateFrom" defaultValue={query.dateFrom ?? ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="appointment-to">To</Label>
              <Input id="appointment-to" type="date" name="dateTo" defaultValue={query.dateTo ?? ""} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="appointment-lead-filter">Lead</Label>
              <Select id="appointment-lead-filter" name="leadId" defaultValue={query.leadId ?? ""}>
                <option value="">All leads</option>
                {leads.map((lead) => (
                  <option key={lead.leadId} value={lead.leadId}>
                    {lead.name} · {lead.mobile}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
              <Button type="submit" size="sm">
                Apply
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href="/admin/appointments">Reset</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Plus aria-hidden className="size-4" />
              Book an appointment
            </CardTitle>
            <CardDescription>Associate it with a visible lead.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createAppointmentAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-lead">Lead</Label>
                <Select id="new-lead" name="leadId" required defaultValue={query.leadId ?? ""}>
                  <option value="">Select a lead</option>
                  {leads.map((lead) => (
                    <option key={lead.leadId} value={lead.leadId}>
                      {lead.name} · {lead.mobile}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-date">Date &amp; time</Label>
                <Input
                  id="new-date"
                  type="datetime-local"
                  name="appointmentDate"
                  required
                  defaultValue={toDatetimeLocal(new Date().toISOString())}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-type">Type</Label>
                <Select id="new-type" name="appointmentType" defaultValue="hearing_test">
                  {APPOINTMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {humanize(type)}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-location-type">Location type</Label>
                <Select id="new-location-type" name="locationType" defaultValue="clinic">
                  {LOCATION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {humanize(type)}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-location">Location name</Label>
                <Input id="new-location" name="location" placeholder="e.g. Indiranagar clinic" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-duration">Duration (minutes)</Label>
                <Input id="new-duration" type="number" name="durationMinutes" min={10} max={240} defaultValue={30} />
              </div>
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                <Label htmlFor="new-notes">Notes</Label>
                <Textarea id="new-notes" name="notes" className="min-h-16" placeholder="Anything the audiologist should know" />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <SubmitButton size="sm" pendingLabel="Booking...">
                  Book appointment
                </SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {appointments.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<CalendarDays aria-hidden className="size-4" />}
              title="No appointments found"
              description="Book an appointment or adjust the filters above."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">When</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Status</TableHead>
                {canWrite ? <TableHead className="pr-5 text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {appointments.map((appointment) => {
                const lead = appointment.lead_id ? leadIndex.get(appointment.lead_id) : undefined;
                return (
                  <TableRow key={appointment.appointment_id}>
                    <TableCell className="pl-5 text-sm">
                      {formatDateTime(appointment.appointment_date)}
                      <p className="text-xs text-muted-foreground">
                        {appointment.duration_minutes ?? 30} min
                      </p>
                    </TableCell>
                    <TableCell>
                      {lead ? (
                        <>
                          <Link href={`/admin/leads/${lead.leadId}`} className="font-medium hover:underline">
                            {lead.name}
                          </Link>
                          <p className="text-xs text-muted-foreground">{lead.mobile}</p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">Unknown lead</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {humanize(appointment.appointment_type)}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {[appointment.location, appointment.location_type].filter(Boolean).map(humanize).join(" · ") || "—"}
                    </TableCell>
                    <TableCell>
                      <AppointmentStatusBadge status={appointment.status} />
                    </TableCell>
                    {canWrite ? (
                      <TableCell className="pr-5">
                        <div className="flex items-center justify-end gap-1">
                          <form action={setAppointmentStatusAction} className="flex items-center gap-1">
                            <input type="hidden" name="appointmentId" value={appointment.appointment_id} />
                            <Select name="status" defaultValue={appointment.status} className="h-7 w-32 text-xs" aria-label="Appointment status">
                              {APPOINTMENT_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {humanize(status)}
                                </option>
                              ))}
                            </Select>
                            <SubmitButton size="xs" variant="outline" pendingLabel="...">
                              Save
                            </SubmitButton>
                          </form>
                          <form action={cancelAppointmentAction}>
                            <input type="hidden" name="appointmentId" value={appointment.appointment_id} />
                            <SubmitButton size="xs" variant="ghost" pendingLabel="...">
                              Cancel
                            </SubmitButton>
                          </form>
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
