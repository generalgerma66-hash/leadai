import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarPlus, MessageSquare, Phone, ShieldAlert } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import {
  AppointmentStatusBadge,
  FollowupStatusBadge,
  LeadPriorityBadge,
  LeadStatusBadge,
} from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { requirePagePermission } from "@/features/auth/session.server";
import {
  addLeadNoteAction,
  assignLeadAction,
  deleteLeadForPrivacyAction,
  recordLeadCallAction,
  scheduleLeadFollowupAction,
  updateLeadDetailsAction,
  updateLeadStatusAction,
  withdrawConsentAction,
} from "@/features/leads/lead.actions";
import { getLeadDetails } from "@/features/leads/lead-admin.service";
import { LEAD_STATUSES } from "@/features/leads/lead.types";
import { listAssignableUsers } from "@/features/users/user.service";
import { can } from "@/lib/auth/guards";
import { NotFoundError } from "@/lib/errors";
import { formatDateTime, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Lead details",
};

export default async function LeadDetailPage(props: PageProps<"/admin/leads/[leadId]">) {
  const user = await requirePagePermission("leads:read");
  const { leadId } = await props.params;

  let details;
  try {
    details = await getLeadDetails(user, leadId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const assignableUsers = await listAssignableUsers(user);
  const names = new Map(assignableUsers.map((person) => [person.id, person.name]));
  const { lead } = details;
  const canWrite = can(user, "leads:write");
  const canAssign = can(user, "leads:assign");
  const canPrivacy = can(user, "privacy:manage");
  const redirectTo = `/admin/leads/${lead.lead_id}`;
  const telHref = `tel:${lead.mobile_number}`;

  return (
    <div className="space-y-4">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/admin/leads">
            <ArrowLeft aria-hidden />
            All leads
          </Link>
        </Button>
        <PageHeader
          title={lead.customer_name}
          description={`${lead.mobile_number} · ${[lead.city, lead.state].filter(Boolean).join(", ") || "Location not provided"} · created ${formatDateTime(lead.created_at)}`}
          actions={
            <>
              <a href={telHref} className="inline-flex">
                <Button size="sm">
                  <Phone aria-hidden />
                  Call
                </Button>
              </a>
              <Button asChild size="sm" variant="outline">
                <a href={`/admin/appointments?leadId=${lead.lead_id}`}>
                  <CalendarPlus aria-hidden />
                  Book appointment
                </a>
              </Button>
            </>
          }
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <LeadStatusBadge status={lead.status} />
          <LeadPriorityBadge priority={lead.priority} />
          <span className="text-xs text-muted-foreground">Lead ID: {lead.lead_id}</span>
          <span className="text-xs text-muted-foreground">
            Consent: {lead.consent === "TRUE" ? "Granted" : "Withdrawn"}
          </span>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Enquiry details</CardTitle>
              <CardDescription>Captured from the website enquiry form.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 sm:grid-cols-2">
                {[
                  ["Enquiry type", humanize(lead.enquiry_type)],
                  ["Product interest", lead.product_interest ?? "—"],
                  ["Source", humanize(lead.source)],
                  ["Medium / campaign", [lead.medium, lead.campaign].filter(Boolean).join(" · ") || "—"],
                  ["Landing page", lead.landing_page],
                  ["Next follow-up", formatDateTime(lead.next_follow_up_at)],
                  ["Last contacted", formatDateTime(lead.last_contacted_at)],
                  ["Lost reason", humanize(lead.lost_reason)],
                ].map(([label, value]) => (
                  <div key={label} className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="truncate text-sm">{value}</dd>
                  </div>
                ))}
              </dl>
              {lead.message ? (
                <div className="mt-4 rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Customer message</p>
                  <p className="mt-1 text-sm whitespace-pre-line">{lead.message}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Follow-ups</CardTitle>
              <CardDescription>{details.followups.length} scheduled for this lead.</CardDescription>
            </CardHeader>
            <CardContent>
              {details.followups.length === 0 ? (
                <EmptyState title="No follow-ups scheduled" description="Use quick actions to schedule the next touchpoint." />
              ) : (
                <ul className="space-y-2">
                  {details.followups.map((followup) => (
                    <li key={followup.followup_id} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium">{formatDateTime(followup.due_date)}</span>
                        <FollowupStatusBadge status={followup.status} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {humanize(followup.channel)} · {humanize(followup.priority)} priority ·{" "}
                        {followup.assigned_to ? (names.get(followup.assigned_to) ?? "Unknown") : "Unassigned"}
                      </p>
                      {followup.notes ? <p className="mt-1 text-sm">{followup.notes}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Appointments</CardTitle>
              <CardDescription>Consultations and demonstrations.</CardDescription>
            </CardHeader>
            <CardContent>
              {details.appointments.length === 0 ? (
                <EmptyState title="No appointments yet" description="Book a consultation from the actions above." />
              ) : (
                <ul className="space-y-2">
                  {details.appointments.map((appointment) => (
                    <li key={appointment.appointment_id} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium">
                          {formatDateTime(appointment.appointment_date)}
                        </span>
                        <AppointmentStatusBadge status={appointment.status} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {humanize(appointment.appointment_type)} ·{" "}
                        {[appointment.location, appointment.location_type].filter(Boolean).map(humanize).join(" · ")}
                      </p>
                      {appointment.notes ? <p className="mt-1 text-sm">{appointment.notes}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Activity timeline</CardTitle>
              <CardDescription>Every call, note and status change.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {canWrite ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <form action={addLeadNoteAction} className="space-y-2 rounded-lg border p-3">
                    <input type="hidden" name="leadId" value={lead.lead_id} />
                    <input type="hidden" name="redirectTo" value={redirectTo} />
                    <Label htmlFor="note-description" className="flex items-center gap-1">
                      <MessageSquare aria-hidden className="size-3.5" /> Add note
                    </Label>
                    <Textarea
                      id="note-description"
                      name="description"
                      required
                      minLength={1}
                      maxLength={2000}
                      placeholder="What happened?"
                      className="min-h-20"
                    />
                    <SubmitButton size="sm" variant="outline">
                      Save note
                    </SubmitButton>
                  </form>

                  <form action={recordLeadCallAction} className="space-y-2 rounded-lg border p-3">
                    <input type="hidden" name="leadId" value={lead.lead_id} />
                    <input type="hidden" name="redirectTo" value={redirectTo} />
                    <Label htmlFor="call-outcome" className="flex items-center gap-1">
                      <Phone aria-hidden className="size-3.5" /> Log a call
                    </Label>
                    <Input id="call-outcome" name="outcome" placeholder="Outcome (e.g. no answer)" maxLength={120} />
                    <Textarea
                      name="description"
                      required
                      placeholder="Call summary"
                      className="min-h-14"
                    />
                    <SubmitButton size="sm" variant="outline">
                      Record call
                    </SubmitButton>
                  </form>
                </div>
              ) : null}

              {details.activities.length === 0 ? (
                <EmptyState title="No activity yet" description="Notes and calls will show up here." />
              ) : (
                <ol className="relative space-y-3 border-l pl-4">
                  {[...details.activities].reverse().map((activity) => (
                    <li key={activity.activity_id} className="relative">
                      <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-teal-600" />
                      <p className="text-sm">{activity.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {humanize(activity.activity_type)}
                        {activity.outcome ? ` · ${humanize(activity.outcome)}` : ""} ·{" "}
                        {names.get(activity.performed_by) ?? activity.performed_by} ·{" "}
                        {formatDateTime(activity.created_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          {canWrite ? (
            <Card>
              <CardHeader>
                <CardTitle>Quick actions</CardTitle>
                <CardDescription>Update this lead without leaving the page.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form action={updateLeadStatusAction} className="space-y-2">
                  <input type="hidden" name="leadId" value={lead.lead_id} />
                  <input type="hidden" name="redirectTo" value={redirectTo} />
                  <Label htmlFor="lead-status-select">Status</Label>
                  <Select id="lead-status-select" name="status" defaultValue={lead.status}>
                    {LEAD_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {humanize(status)}
                      </option>
                    ))}
                  </Select>
                  <Input
                    name="lostReason"
                    placeholder="Reason (for lost / invalid leads)"
                    maxLength={200}
                    defaultValue={lead.lost_reason ?? ""}
                  />
                  <SubmitButton size="sm" variant="outline">
                    Update status
                  </SubmitButton>
                </form>

                {canAssign ? (
                  <form action={assignLeadAction} className="space-y-2 border-t pt-4">
                    <input type="hidden" name="leadId" value={lead.lead_id} />
                    <input type="hidden" name="redirectTo" value={redirectTo} />
                    <Label htmlFor="lead-assign-select">Assigned salesperson</Label>
                    <Select id="lead-assign-select" name="assignedTo" defaultValue={lead.assigned_to ?? ""}>
                      <option value="">Unassigned</option>
                      {assignableUsers.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.name} · {humanize(person.role)}
                        </option>
                      ))}
                    </Select>
                    <SubmitButton size="sm" variant="outline">
                      Assign lead
                    </SubmitButton>
                  </form>
                ) : null}

                <form action={scheduleLeadFollowupAction} className="space-y-2 border-t pt-4">
                  <input type="hidden" name="leadId" value={lead.lead_id} />
                  <input type="hidden" name="redirectTo" value={redirectTo} />
                  <Label htmlFor="followup-due">Schedule follow-up</Label>
                  <Input id="followup-due" type="datetime-local" name="dueAt" required />
                  <Select name="channel" defaultValue="call" aria-label="Follow-up channel">
                    {["call", "whatsapp", "email", "sms", "in_person"].map((channel) => (
                      <option key={channel} value={channel}>
                        {humanize(channel)}
                      </option>
                    ))}
                  </Select>
                  <Textarea name="notes" placeholder="Agenda or notes" className="min-h-14" />
                  <SubmitButton size="sm" variant="outline">
                    Schedule
                  </SubmitButton>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {canWrite ? (
            <Card>
              <CardHeader>
                <CardTitle>Customer details</CardTitle>
                <CardDescription>Correct contact information.</CardDescription>
              </CardHeader>
              <CardContent>
                <form action={updateLeadDetailsAction} className="space-y-2">
                  <input type="hidden" name="leadId" value={lead.lead_id} />
                  <input type="hidden" name="redirectTo" value={redirectTo} />
                  <div className="space-y-1.5">
                    <Label htmlFor="lead-name">Name</Label>
                    <Input id="lead-name" name="customerName" defaultValue={lead.customer_name} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lead-mobile">Mobile</Label>
                    <Input id="lead-mobile" name="mobileNumber" defaultValue={lead.mobile_number} required />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="lead-city-input">City</Label>
                      <Input id="lead-city-input" name="city" defaultValue={lead.city ?? ""} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="lead-state-input">State</Label>
                      <Input id="lead-state-input" name="state" defaultValue={lead.state ?? ""} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lead-product">Product interest</Label>
                    <Input id="lead-product" name="productInterest" defaultValue={lead.product_interest ?? ""} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lead-message">Message</Label>
                    <Textarea id="lead-message" name="message" defaultValue={lead.message ?? ""} className="min-h-16" />
                  </div>
                  <SubmitButton size="sm" variant="outline">
                    Save details
                  </SubmitButton>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Consent</CardTitle>
              <CardDescription>Privacy and do-not-contact state.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm">
                Consent {lead.consent === "TRUE" ? "granted" : "withdrawn"}
                {lead.consent_timestamp ? ` on ${formatDateTime(lead.consent_timestamp)}` : ""}.
              </p>
              <p className="text-xs text-muted-foreground">Version: {lead.consent_version || "—"}</p>
              {canWrite && lead.consent === "TRUE" ? (
                <form action={withdrawConsentAction}>
                  <input type="hidden" name="leadId" value={lead.lead_id} />
                  <input type="hidden" name="redirectTo" value={redirectTo} />
                  <SubmitButton size="sm" variant="destructive" pendingLabel="Withdrawing...">
                    <ShieldAlert aria-hidden />
                    Withdraw consent
                  </SubmitButton>
                </form>
              ) : null}
              {canPrivacy ? (
                <div className="space-y-3 border-t pt-3">
                  <p className="text-xs text-muted-foreground">
                    Privacy operations are audited. Downloading includes the full enquiry record for a
                    data-principal access request.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <a href={`/admin/leads/${lead.lead_id}/privacy-export`}>Download access export</a>
                    </Button>
                    <form action={deleteLeadForPrivacyAction}>
                      <input type="hidden" name="leadId" value={lead.lead_id} />
                      <ConfirmSubmit
                        size="sm"
                        variant="destructive"
                        message="Anonymise and archive this enquiry? Contact details will be removed permanently."
                        pendingLabel="Deleting..."
                      >
                        Delete / anonymise enquiry
                      </ConfirmSubmit>
                    </form>
                  </div>
                </div>
              ) : null}
              {details.consentLogs.length > 0 ? (
                <ul className="space-y-1 border-t pt-3 text-xs text-muted-foreground">
                  {details.consentLogs.map((log) => (
                    <li key={log.consent_id}>
                      {humanize(log.consent_purpose)} · v{log.consent_text_version} ·{" "}
                      {formatDateTime(log.consent_timestamp)}
                      {log.withdrawn_at ? ` · withdrawn ${formatDateTime(log.withdrawn_at)}` : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
