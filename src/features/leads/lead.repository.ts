import "server-only";

import { getSheetsClient } from "@/lib/sheets/client";
import { SheetTable } from "@/lib/sheets/table";

import type { AppointmentRow } from "@/lib/google-sheets/appointments";
import type { CustomerRow } from "@/lib/google-sheets/customers";
import type { FollowupRow } from "@/lib/google-sheets/followups";

import type {
  ConsentLogRow,
  LeadActivityRow,
  LeadRow,
  LeadTables,
  NotificationRow,
  SubmissionKeyRow,
} from "./lead.types";

export function getLeadTables(): LeadTables {
  const api = getSheetsClient();
  return {
    leads: new SheetTable<LeadRow>(api, "Leads", {
      cacheTtlMs: 15_000,
      idColumn: "lead_id",
    }),
    submissionKeys: new SheetTable<SubmissionKeyRow>(api, "SubmissionKeys", {
      cacheTtlMs: 15_000,
    }),
    activities: new SheetTable<LeadActivityRow>(api, "Lead_Activities", {
      enableCache: false,
      idColumn: "activity_id",
    }),
    notifications: new SheetTable<NotificationRow>(api, "Notifications", {
      enableCache: false,
      idColumn: "notification_id",
    }),
    consentLogs: new SheetTable<ConsentLogRow>(api, "Consent_Logs", {
      enableCache: false,
      idColumn: "consent_id",
    }),
    followups: new SheetTable<FollowupRow>(api, "Followups", {
      cacheTtlMs: 15_000,
      idColumn: "followup_id",
    }),
    appointments: new SheetTable<AppointmentRow>(api, "Appointments", {
      cacheTtlMs: 30_000,
      idColumn: "appointment_id",
    }),
    customers: new SheetTable<CustomerRow>(api, "Customers", {
      cacheTtlMs: 15_000,
      idColumn: "customer_id",
    }),
  };
}
