"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminUser } from "@/features/auth/session.server";
import {
  formOptional,
  formString,
  withMessage,
} from "@/features/admin/action-utils";

import {
  appointmentCreateSchema,
  appointmentUpdateSchema,
} from "./appointment.schema";
import {
  createAppointment,
  deleteAppointment,
  updateAppointment,
} from "./appointment.service";

const BASE = "/admin/appointments";

function fail(message: string): never {
  redirect(withMessage(BASE, "error", message));
}

function done(message: string): never {
  revalidatePath(BASE);
  redirect(withMessage(BASE, "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

export async function createAppointmentAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const parsed = appointmentCreateSchema.safeParse({
    leadId: formOptional(formData, "leadId"),
    customerId: formOptional(formData, "customerId"),
    appointmentDate: formString(formData, "appointmentDate"),
    appointmentType: formString(formData, "appointmentType"),
    locationType: formOptional(formData, "locationType") ?? "clinic",
    location: formOptional(formData, "location"),
    address: formOptional(formData, "address"),
    durationMinutes: formOptional(formData, "durationMinutes") ?? "30",
    audiologistId: formOptional(formData, "audiologistId"),
    status: formOptional(formData, "status") ?? "scheduled",
    notes: formOptional(formData, "notes"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));

  try {
    await createAppointment(principal, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not create the appointment");
  }
  done("Appointment created");
}

export async function updateAppointmentAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const appointmentId = formString(formData, "appointmentId");
  if (!appointmentId) fail("Appointment is required");

  const parsed = appointmentUpdateSchema.safeParse({
    appointmentDate: formOptional(formData, "appointmentDate"),
    appointmentType: formOptional(formData, "appointmentType"),
    locationType: formOptional(formData, "locationType"),
    location: formOptional(formData, "location"),
    address: formOptional(formData, "address"),
    durationMinutes: formOptional(formData, "durationMinutes"),
    audiologistId: formOptional(formData, "audiologistId"),
    status: formOptional(formData, "status"),
    notes: formOptional(formData, "notes"),
    rescheduleReason: formOptional(formData, "rescheduleReason"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));

  try {
    await updateAppointment(principal, appointmentId, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the appointment");
  }
  done("Appointment updated");
}

export async function setAppointmentStatusAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const appointmentId = formString(formData, "appointmentId");
  const status = formString(formData, "status");

  const parsed = appointmentUpdateSchema.safeParse({ status });
  if (!parsed.success) fail(firstIssue(parsed.error));

  try {
    await updateAppointment(principal, appointmentId, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the appointment status");
  }
  done("Appointment status updated");
}

export async function cancelAppointmentAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const appointmentId = formString(formData, "appointmentId");
  if (!appointmentId) fail("Appointment is required");

  try {
    await deleteAppointment(principal, appointmentId);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not cancel the appointment");
  }
  done("Appointment cancelled");
}
