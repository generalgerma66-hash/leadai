import { describe, expect, it } from "vitest";

import { parseServerEnv, type ServerEnv } from "@/config/env";
import type { Principal } from "@/lib/auth/guards";
import { InMemoryAuditRepository } from "@/lib/audit";
import type { SheetRepository } from "@/lib/google-sheets/repository";

import { leadSubmissionSchema } from "@/features/leads/lead.schema";
import { submitLead } from "@/features/leads/lead.service";
import { processPendingNotifications } from "@/features/notifications/notification-dispatcher.service";
import {
  addLeadActivity,
  getLeadDetails,
  listLeads,
  updateLead,
} from "@/features/leads/lead-admin.service";
import { leadActivityCreateSchema, leadListQuerySchema, leadPatchSchema } from "@/features/leads/lead-admin.schema";
import { createFollowup } from "@/features/followups/followup.service";
import { followupCreateSchema } from "@/features/followups/followup.schema";
import { createAppointment } from "@/features/appointments/appointment.service";
import { appointmentCreateSchema } from "@/features/appointments/appointment.schema";
import type {
  ConsentLogRow,
  CustomerRow,
  FollowupRow,
  LeadActivityRow,
  LeadRow,
  LeadTable,
  LeadTables,
  NotificationRow,
  SubmissionKeyRow,
} from "@/features/leads/lead.types";
import type { AppointmentRow } from "@/lib/google-sheets/appointments";

const NOW = Date.parse("2026-12-13T10:00:00.000Z");
const NOW_ISO = new Date(NOW).toISOString();

const MANAGER: Principal = { id: "USR_MANAGER", role: "sales_manager" };
const EXECUTIVE: Principal = { id: "USR_SALES", role: "sales_executive" };

function env(overrides: Record<string, string> = {}): ServerEnv {
  return parseServerEnv({
    APP_URL: "https://hearlead.example",
    SESSION_SECRET: "s".repeat(40),
    CRON_SECRET: "c".repeat(20),
    GOOGLE_SERVICE_ACCOUNT_EMAIL: "svc@example.iam.gserviceaccount.com",
    GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",
    SHEETS_SPREADSHEET_ID: "spreadsheet-id",
    TIGRIS_ACCESS_KEY_ID: "access-key",
    TIGRIS_SECRET_ACCESS_KEY: "secret-key",
    TIGRIS_BUCKET_NAME: "hearlead",
    NOTIFY_TO_SALES: "sales@example.com",
    ...overrides,
  });
}

function leadTable<T extends object>(idKey: keyof T, seed: T[] = []): LeadTable<T> & { rows: T[] } {
  const rows = [...seed];
  const idOf = (row: T) => String((row as Record<string, unknown>)[idKey as string]);
  return {
    rows,
    list: async () => [...rows],
    append: async (record: T) => {
      rows.push(record);
      return record;
    },
    findById: async (id: string) => rows.find((row) => idOf(row) === id),
    updateById: async (id: string, patch: Partial<T>) => {
      const row = rows.find((item) => idOf(item) === id);
      if (!row) throw new Error(`Missing row ${id}`);
      Object.assign(row, patch);
      return row;
    },
  };
}

function sheetRepository<T extends object>(table: LeadTable<T> & { rows: T[] }): SheetRepository<T> {
  const repo = {
    list: () => table.list(),
    findById: (id: string) => table.findById?.(id),
    findOne: async (predicate: (row: T) => boolean) => (await table.list()).find(predicate),
    filter: async (predicate: (row: T) => boolean) => (await table.list()).filter(predicate),
    exists: async (predicate: (row: T) => boolean) => (await table.list()).some(predicate),
    findDuplicate: async (predicate: (row: T) => boolean) => (await table.list()).find(predicate),
    count: async () => (await table.list()).length,
    create: (record: T) => table.append(record),
    createMany: async (records: T[]) => {
      for (const record of records) await table.append(record);
      return records;
    },
    update: async (id: string, patch: Partial<T>) => {
      if (!table.updateById) throw new Error("updateById unavailable");
      return table.updateById(id, patch);
    },
  };
  return repo as unknown as SheetRepository<T>;
}

function makeTables(): LeadTables & {
  leads: LeadTable<LeadRow> & { rows: LeadRow[] };
  activities: LeadTable<LeadActivityRow> & { rows: LeadActivityRow[] };
  notifications: LeadTable<NotificationRow> & { rows: NotificationRow[] };
  consentLogs: LeadTable<ConsentLogRow> & { rows: ConsentLogRow[] };
  followups: LeadTable<FollowupRow> & { rows: FollowupRow[] };
  customers: LeadTable<CustomerRow> & { rows: CustomerRow[] };
} {
  return {
    leads: leadTable<LeadRow>("lead_id"),
    submissionKeys: leadTable<SubmissionKeyRow>("id"),
    activities: leadTable<LeadActivityRow>("activity_id"),
    notifications: leadTable<NotificationRow>("notification_id"),
    consentLogs: leadTable<ConsentLogRow>("consent_id"),
    followups: leadTable<FollowupRow>("followup_id"),
    customers: leadTable<CustomerRow>("customer_id"),
  } as LeadTables & {
    leads: LeadTable<LeadRow> & { rows: LeadRow[] };
    activities: LeadTable<LeadActivityRow> & { rows: LeadActivityRow[] };
    notifications: LeadTable<NotificationRow> & { rows: NotificationRow[] };
    consentLogs: LeadTable<ConsentLogRow> & { rows: ConsentLogRow[] };
    followups: LeadTable<FollowupRow> & { rows: FollowupRow[] };
    customers: LeadTable<CustomerRow> & { rows: CustomerRow[] };
  };
}

describe("complete customer and admin journey (service integration with fake Sheets)", () => {
  it("runs enquiry → notification → assignment → call → follow-up → appointment → conversion/customer", async () => {
    const tables = makeTables();
    const audits = new InMemoryAuditRepository();
    const sent: Array<{ to: string; subject: string; text: string }> = [];

    // 1. Visitor submits a valid, consented callback enquiry.
    const input = leadSubmissionSchema.parse({
      name: "Asha Rao",
      mobile: "+91 98765 43210",
      consent: true,
      city: "Pune",
      state: "Maharashtra",
      message: "I want guidance on RIC hearing aids.",
      landingPage: "/products/aria-ric",
      submissionId: crypto.randomUUID(),
    });
    const submitted = await submitLead(
      input,
      { requestId: "REQ_JOURNEY", ip: "203.0.113.10", userAgent: "vitest", now: NOW },
      { tables, env: env(), now: () => NOW },
    );
    expect(submitted.outcome).toBe("created");
    expect(submitted.leadId).toBeTruthy();

    const leadId = submitted.leadId!;
    const storedLead = tables.leads.rows.find((lead) => lead.lead_id === leadId)!;
    expect(storedLead).toMatchObject({
      customer_name: "Asha Rao",
      mobile_number: "9876543210",
      consent: "TRUE",
      consent_version: "2026-12-v1",
      status: "callback_pending",
    });
    expect(storedLead.consent_timestamp).toBe(NOW_ISO);
    expect(tables.consentLogs.rows).toHaveLength(1);
    expect(tables.followups.rows.some((row) => row.lead_id === leadId && row.status === "pending")).toBe(true);
    expect(tables.notifications.rows).toHaveLength(1);
    expect(tables.notifications.rows[0]).toMatchObject({ status: "pending", recipient: "sales@example.com" });

    // Duplicate submission is idempotent and generic (no second lead).
    const duplicate = await submitLead(
      input,
      { requestId: "REQ_JOURNEY_2", ip: "203.0.113.10", now: NOW + 60_000 },
      { tables, env: env(), now: () => NOW + 60_000 },
    );
    expect(duplicate.outcome).toBe("duplicate_submission");
    expect(tables.leads.rows).toHaveLength(1);

    // 2. Notification dispatcher sends the queued admin notification (no customer mobile in the email).
    const dispatched = await processPendingNotifications(
      { limit: 10 },
      {
        tables,
        audits,
        env: env(),
        now: () => NOW,
        sendEmail: async (message) => {
          sent.push(message);
          return true;
        },
      },
    );
    expect(dispatched.sent).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("sales@example.com");
    expect(sent[0]?.text).toContain(leadId);
    expect(sent[0]?.text).not.toContain("9876543210");
    expect(tables.notifications.rows[0]?.status).toBe("sent");

    // 3. Sales manager assigns the lead; executive can then see it, another executive cannot.
    const assigned = await updateLead(
      MANAGER,
      leadId,
      leadPatchSchema.parse({ assignedTo: EXECUTIVE.id }),
      { tables, audits, now: () => NOW },
    );
    expect(assigned.assigned_to).toBe(EXECUTIVE.id);

    const executiveList = await listLeads(EXECUTIVE, leadListQuerySchema.parse({}), { tables });
    expect(executiveList.items.map((lead) => lead.lead_id)).toEqual([leadId]);
    const otherExecutive: Principal = { id: "USR_OTHER", role: "sales_executive" };
    const otherList = await listLeads(otherExecutive, leadListQuerySchema.parse({}), { tables });
    expect(otherList.total).toBe(0);

    // 4. Executive records the callback; lead moves to contacted.
    await addLeadActivity(
      EXECUTIVE,
      leadId,
      leadActivityCreateSchema.parse({ activityType: "call", channel: "phone", description: "Spoke to Asha about RIC options." }),
      { tables, now: () => NOW + 3_600_000 },
    );
    const afterCall = await getLeadDetails(MANAGER, leadId, { tables });
    expect(afterCall.lead.status).toBe("contacted");
    expect(afterCall.lead.last_contacted_at).toBeTruthy();

    // 5. Executive schedules a follow-up and books a demonstration appointment.
    const followup = await createFollowup(
      EXECUTIVE,
      followupCreateSchema.parse({
        leadId,
        assignedTo: EXECUTIVE.id,
        channel: "call",
        priority: "high",
        dueAt: new Date(NOW + 2 * 24 * 60 * 60 * 1000).toISOString(),
        notes: "Share written quotation",
      }),
      { tables: { followups: tables.followups, leads: tables.leads, activities: tables.activities }, now: () => NOW },
    );
    expect(followup.status).toBe("pending");

    const appointments = leadTable<AppointmentRow>("appointment_id");
    const appointment = await createAppointment(
      EXECUTIVE,
      appointmentCreateSchema.parse({
        leadId,
        appointmentDate: new Date(NOW + 3 * 24 * 60 * 60 * 1000).toISOString(),
        appointmentType: "demo",
        locationType: "home",
        status: "scheduled",
      }),
      {
        appointments: sheetRepository(appointments),
        leads: sheetRepository(tables.leads),
        now: () => NOW,
      },
    );
    expect(appointment.lead_id).toBe(leadId);
    expect(appointments.rows).toHaveLength(1);

    // 6. Executive converts the lead; a customer record is created and linked.
    const converted = await updateLead(
      EXECUTIVE,
      leadId,
      leadPatchSchema.parse({ status: "converted" }),
      { tables, audits, now: () => NOW + 4 * 24 * 60 * 60 * 1000 },
    );
    expect(converted.status).toBe("converted");
    expect(converted.customer_id).toBeTruthy();
    expect(tables.customers.rows).toHaveLength(1);
    expect(tables.customers.rows[0]).toMatchObject({
      customer_id: converted.customer_id,
      lead_id: leadId,
      mobile: "9876543210",
      status: "active",
    });

    const finalDetails = await getLeadDetails(MANAGER, leadId, { tables });
    expect(finalDetails.activities.some((row) => row.activity_type === "call")).toBe(true);
    expect(finalDetails.followups.length).toBeGreaterThanOrEqual(2);
  });
});
