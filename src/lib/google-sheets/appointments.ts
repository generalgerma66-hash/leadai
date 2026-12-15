import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Appointments` worksheet repository. */

export interface AppointmentRow {
  appointment_id: string;
  lead_id?: string;
  customer_id?: string;
  appointment_date: string;
  appointment_type: string;
  location_type?: string;
  location?: string;
  address?: string;
  duration_minutes?: number | string;
  audiologist_id?: string;
  status: string;
  notes?: string;
  reschedule_reason?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const APPOINTMENTS_SHEET = "Appointments" as const;
export const APPOINTMENTS_ID_COLUMN = "appointment_id" as const;

export function createAppointmentsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<AppointmentRow> {
  return createRepository<AppointmentRow>(api, {
    worksheet: APPOINTMENTS_SHEET,
    idColumn: APPOINTMENTS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}
