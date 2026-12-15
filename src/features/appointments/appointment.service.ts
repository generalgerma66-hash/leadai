import "server-only";

import type { Role } from "@/config/permissions";
import { assertPermission, type Principal } from "@/lib/auth/guards";
import { NotFoundError, UpstreamError } from "@/lib/errors";
import {
  createAppointmentsRepository,
  type AppointmentRow,
} from "@/lib/google-sheets/appointments";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { createLeadsRepository, type LeadRow } from "@/lib/google-sheets/leads";
import { createId } from "@/lib/utils/id";

import type {
  AppointmentCreateInput,
  AppointmentListQuery,
  AppointmentUpdateInput,
} from "./appointment.schema";

/** Appointment management with lead/customer association and scoped reads. */

export interface AppointmentServiceDeps {
  appointments?: SheetRepository<AppointmentRow>;
  leads?: SheetRepository<LeadRow>;
  now?: () => number;
}

function resolve(deps: AppointmentServiceDeps) {
  return {
    appointments: deps.appointments ?? createAppointmentsRepository(),
    leads: deps.leads ?? createLeadsRepository(),
  };
}

function timestamp(value: string | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function canViewAll(role: Role): boolean {
  return (
    role === "super_admin" ||
    role === "sales_manager" ||
    role === "audiologist_reviewer"
  );
}

async function visibleAppointments(
  principal: Principal,
  deps: ReturnType<typeof resolve>,
): Promise<AppointmentRow[]> {
  const appointments = (await deps.appointments.list()).filter(
    (appointment) => !appointment.archived_at,
  );
  if (canViewAll(principal.role)) return appointments;
  if (principal.role !== "sales_executive") return [];

  const leads = await deps.leads.list();
  const allowed = new Set(
    leads.filter((lead) => lead.assigned_to === principal.id).map((lead) => lead.lead_id),
  );
  return appointments.filter(
    (appointment) =>
      appointment.audiologist_id === principal.id ||
      (appointment.lead_id !== undefined && allowed.has(appointment.lead_id)),
  );
}

export async function listAppointments(
  principal: Principal,
  query: AppointmentListQuery = {},
  deps: AppointmentServiceDeps = {},
): Promise<AppointmentRow[]> {
  assertPermission(principal, "appointments:read");
  const resolved = resolve(deps);
  return (await visibleAppointments(principal, resolved))
    .filter((appointment) => (query.status ? appointment.status === query.status : true))
    .filter((appointment) => (query.leadId ? appointment.lead_id === query.leadId : true))
    .filter((appointment) =>
      query.assignedTo ? appointment.audiologist_id === query.assignedTo : true,
    )
    .filter((appointment) => {
      const key = (appointment.appointment_date ?? "").slice(0, 10);
      if (query.dateFrom && key < query.dateFrom) return false;
      if (query.dateTo && key > query.dateTo) return false;
      return true;
    })
    .sort((a, b) => timestamp(a.appointment_date) - timestamp(b.appointment_date));
}

export interface AppointmentLeadIndexEntry {
  leadId: string;
  name: string;
  mobile: string;
}

/** Minimal lead index (id/name/mobile) for appointment forms and lists. */
export async function listAppointmentLeadIndex(
  principal: Principal,
  deps: AppointmentServiceDeps = {},
): Promise<AppointmentLeadIndexEntry[]> {
  assertPermission(principal, "appointments:read");
  const resolved = resolve(deps);
  const leads = (await resolved.leads.list()).filter((lead) => !lead.archived_at);

  return leads
    .filter(
      (lead) =>
        canViewAll(principal.role) ||
        (principal.role === "sales_executive" && lead.assigned_to === principal.id),
    )
    .map((lead) => ({
      leadId: lead.lead_id,
      name: lead.customer_name,
      mobile: lead.mobile_number,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createAppointment(
  principal: Principal,
  input: AppointmentCreateInput,
  deps: AppointmentServiceDeps = {},
): Promise<AppointmentRow> {
  assertPermission(principal, "appointments:write");
  const resolved = resolve(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();

  if (input.leadId) {
    const lead = await resolved.leads.findById(input.leadId);
    if (!lead || lead.archived_at) throw new NotFoundError("Lead not found");
    if (principal.role === "sales_executive" && lead.assigned_to !== principal.id) {
      throw new NotFoundError("Lead not found");
    }
  }

  const row: AppointmentRow = {
    appointment_id: createId("APPT"),
    lead_id: input.leadId,
    customer_id: input.customerId,
    appointment_date: input.appointmentDate,
    appointment_type: input.appointmentType,
    location_type: input.locationType,
    location: input.location,
    address: input.address,
    duration_minutes: input.durationMinutes,
    audiologist_id: input.audiologistId,
    status: input.status,
    notes: input.notes,
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };

  return resolved.appointments.create(row);
}

async function requireAppointment(
  principal: Principal,
  deps: ReturnType<typeof resolve>,
  appointmentId: string,
): Promise<AppointmentRow> {
  const visible = await visibleAppointments(principal, deps);
  const appointment = visible.find((item) => item.appointment_id === appointmentId);
  if (!appointment) throw new NotFoundError("Appointment not found");
  return appointment;
}

export async function updateAppointment(
  principal: Principal,
  appointmentId: string,
  input: AppointmentUpdateInput,
  deps: AppointmentServiceDeps = {},
): Promise<AppointmentRow> {
  assertPermission(principal, "appointments:write");
  const resolved = resolve(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const appointment = await requireAppointment(principal, resolved, appointmentId);

  const patch: Partial<AppointmentRow> = {
    updated_at: nowIso,
    updated_by: principal.id,
  };
  if (input.appointmentDate !== undefined) patch.appointment_date = input.appointmentDate;
  if (input.appointmentType !== undefined) patch.appointment_type = input.appointmentType;
  if (input.locationType !== undefined) patch.location_type = input.locationType;
  if (input.location !== undefined) patch.location = input.location;
  if (input.address !== undefined) patch.address = input.address;
  if (input.durationMinutes !== undefined) patch.duration_minutes = input.durationMinutes;
  if (input.audiologistId !== undefined) patch.audiologist_id = input.audiologistId;
  if (input.status !== undefined) patch.status = input.status;
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.rescheduleReason !== undefined) patch.reschedule_reason = input.rescheduleReason;

  return resolved.appointments.update(appointment.appointment_id, patch);
}

export async function deleteAppointment(
  principal: Principal,
  appointmentId: string,
  deps: AppointmentServiceDeps = {},
): Promise<AppointmentRow> {
  assertPermission(principal, "appointments:write");
  const resolved = resolve(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const appointment = await requireAppointment(principal, resolved, appointmentId);
  if (!resolved.appointments.update) throw new UpstreamError("Unavailable");
  return resolved.appointments.update(appointment.appointment_id, {
    status: "cancelled",
    archived_at: nowIso,
    updated_at: nowIso,
    updated_by: principal.id,
  });
}
