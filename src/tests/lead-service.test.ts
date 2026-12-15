import { describe, expect, it, vi } from "vitest";

import { parseServerEnv } from "@/config/env";
import { leadSubmissionSchema, type LeadSubmissionInput } from "@/features/leads/lead.schema";
import { submitLead } from "@/features/leads/lead.service";
import type {
  ConsentLogRow,
  FollowupRow,
  LeadActivityRow,
  LeadRow,
  LeadTable,
  NotificationRow,
  SubmissionKeyRow,
} from "@/features/leads/lead.types";

const NOW = Date.parse("2026-12-12T10:00:00.000Z");

const baseEnv = {
  APP_URL: "https://hearlead.example",
  SESSION_SECRET: "s".repeat(40),
  CRON_SECRET: "c".repeat(20),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "svc@example.iam.gserviceaccount.com",
  GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",
  SHEETS_SPREADSHEET_ID: "spreadsheet-id",
  NOTIFY_TO_SALES: "sales@hearlead.example",
  TIGRIS_ACCESS_KEY_ID: "access-key",
  TIGRIS_SECRET_ACCESS_KEY: "secret-key",
  TIGRIS_BUCKET_NAME: "hearlead",
  TIGRIS_BUCKET_PUBLIC: "hearlead-public",
  TIGRIS_BUCKET_PRIVATE: "hearlead-private",
};

type FakeTable<T> = LeadTable<T> & { rows: T[] };

function recordId(record: unknown): string | undefined {
  if (typeof record !== "object" || record === null) return undefined;
  const item = record as Record<string, unknown>;
  for (const key of ["lead_id", "followup_id", "consent_id", "notification_id", "activity_id", "id"]) {
    const value = item[key];
    if (typeof value === "string" && value.length > 0) return value;
  }
  return undefined;
}

function createTable<T>(): FakeTable<T> {
  const rows: T[] = [];
  return {
    rows,
    list: async () => [...rows],
    append: async (record: T) => {
      rows.push(record);
      return record;
    },
    findById: async (id: string) => rows.find((row) => recordId(row) === id),
    updateById: async (id: string, patch: Partial<T>) => {
      const row = rows.find((item) => recordId(item) === id);
      if (!row) throw new Error(`Missing row ${id}`);
      Object.assign(row, patch);
      const withVersion = row as { version?: unknown };
      if (withVersion.version !== undefined) {
        withVersion.version = Number(withVersion.version) + 1;
      }
      return row;
    },
  };
}

function createTables() {
  return {
    leads: createTable<LeadRow>(),
    submissionKeys: createTable<SubmissionKeyRow>(),
    activities: createTable<LeadActivityRow>(),
    notifications: createTable<NotificationRow>(),
    consentLogs: createTable<ConsentLogRow>(),
    followups: createTable<FollowupRow>(),
  };
}

function makeInput(overrides: Record<string, unknown> = {}): LeadSubmissionInput {
  return leadSubmissionSchema.parse({
    name: "Asha Rao",
    mobile: "9876543210",
    consent: true,
    submissionId: crypto.randomUUID(),
    ...overrides,
  });
}

const context = {
  requestId: "REQ_01JTEST",
  ip: "203.0.113.5",
  userAgent: "vitest-agent",
  referrer: "https://hearlead.example/blog",
  now: NOW,
};

function env(overrides: Record<string, string> = {}) {
  return parseServerEnv({ ...baseEnv, ...overrides });
}

describe("submitLead", () => {
  it("creates a lead, idempotency key and notification", async () => {
    const tables = createTables();
    const result = await submitLead(makeInput(), context, { tables, env: env() });

    expect(result.outcome).toBe("created");
    expect(tables.leads.rows).toHaveLength(1);

    const lead = tables.leads.rows[0]!;
    expect(lead.consent).toBe("TRUE");
    expect(lead.consent_version).toBeTruthy();
    expect(lead.mobile_number).toBe("9876543210");
    expect(lead.version).toBe(1);
    expect(lead.ip_hash).toHaveLength(32);
    expect(lead.ip_hash).not.toContain("203.0.113.5");
    expect(lead.status).toBe("callback_pending");
    expect(lead.stage_key).toBe("new");

    expect(tables.submissionKeys.rows).toHaveLength(1);
    expect(tables.activities.rows).toHaveLength(1);
    expect(tables.activities.rows[0]!.activity_type).toBe("callback_requested");
    expect(tables.consentLogs.rows).toHaveLength(1);
    expect(tables.consentLogs.rows[0]).toMatchObject({
      lead_id: lead.lead_id,
      consent_purpose: "callback",
      consent_text_version: lead.consent_version,
      source: "public_form",
    });
    expect(tables.followups.rows).toHaveLength(1);
    expect(tables.followups.rows[0]).toMatchObject({
      lead_id: lead.lead_id,
      assigned_to: "",
      channel: "phone",
      status: "pending",
    });
    expect(tables.notifications.rows).toHaveLength(1);
    expect(tables.notifications.rows[0]!.status).toBe("pending");
    expect(tables.notifications.rows[0]!.payload_json).toContain(lead.lead_id);
  });

  it("returns duplicate_submission for the same submission id", async () => {
    const tables = createTables();
    const input = makeInput();

    const first = await submitLead(input, context, { tables, env: env() });
    const second = await submitLead(input, context, { tables, env: env() });

    expect(first.outcome).toBe("created");
    expect(second.outcome).toBe("duplicate_submission");
    expect(second.leadId).toBe(first.leadId);
    expect(tables.leads.rows).toHaveLength(1);
    expect(tables.submissionKeys.rows).toHaveLength(1);
  });

  it("attaches a repeat enquiry to the existing lead inside the window", async () => {
    const tables = createTables();
    const first = await submitLead(makeInput(), context, { tables, env: env() });

    const repeat = await submitLead(
      makeInput({ message: "Please call in the evening" }),
      { ...context, now: NOW + 60 * 60 * 1_000 },
      { tables, env: env() },
    );

    expect(repeat.outcome).toBe("repeat_enquiry");
    expect(repeat.leadId).toBe(first.leadId);
    expect(tables.leads.rows).toHaveLength(1);
    expect(tables.submissionKeys.rows).toHaveLength(2);
    expect(tables.activities.rows).toHaveLength(2);
    expect(tables.activities.rows[1]!.lead_id).toBe(first.leadId);
    expect(tables.activities.rows[1]!.description).toMatch(/repeat/i);
    expect(tables.consentLogs.rows).toHaveLength(2);
    expect(tables.followups.rows).toHaveLength(1);
    expect(tables.notifications.rows).toHaveLength(1);
  });

  it("creates a new lead when the previous enquiry is outside the window", async () => {
    const tables = createTables();
    await submitLead(makeInput(), context, { tables, env: env() });

    const later = await submitLead(
      makeInput(),
      { ...context, now: NOW + 25 * 60 * 60 * 1_000 },
      { tables, env: env() },
    );

    expect(later.outcome).toBe("created");
    expect(tables.leads.rows).toHaveLength(2);
    expect(tables.consentLogs.rows).toHaveLength(2);
    expect(tables.followups.rows).toHaveLength(2);
    expect(tables.notifications.rows).toHaveLength(2);
  });

  it("does not enqueue a notification when no recipients are configured", async () => {
    const tables = createTables();
    await submitLead(makeInput(), context, {
      tables,
      env: env({ NOTIFY_TO_SALES: "" }),
    });

    expect(tables.leads.rows).toHaveLength(1);
    expect(tables.notifications.rows).toHaveLength(0);
  });

  it("keeps the lead when notification enqueueing fails", async () => {
    const tables = createTables();
    tables.notifications.append = async () => {
      throw new Error("notifications sheet unavailable");
    };
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const result = await submitLead(makeInput(), context, { tables, env: env() });
      expect(result.outcome).toBe("created");
      expect(tables.leads.rows).toHaveLength(1);
      expect(tables.submissionKeys.rows).toHaveLength(1);
    } finally {
      logSpy.mockRestore();
    }
  });

  it("sends notifications to every configured recipient", async () => {
    const tables = createTables();
    await submitLead(makeInput(), context, {
      tables,
      env: env({ NOTIFY_TO_SALES: "sales@example.com, ops@example.com" }),
    });

    expect(tables.notifications.rows.map((row) => row.recipient)).toEqual([
      "sales@example.com",
      "ops@example.com",
    ]);
    for (const row of tables.notifications.rows) {
      expect(row.payload_json).not.toContain("9876543210");
      expect(row.payload_json).not.toContain("Asha Rao");
    }
  });

  it("does not save a lead when consent logging fails in Sheets", async () => {
    const tables = createTables();
    tables.consentLogs.append = async () => {
      throw new Error("consent sheet unavailable");
    };

    await expect(submitLead(makeInput(), context, { tables, env: env() })).rejects.toThrow(
      /consent sheet unavailable/,
    );
    expect(tables.leads.rows).toHaveLength(0);
    expect(tables.submissionKeys.rows).toHaveLength(0);
    expect(tables.notifications.rows).toHaveLength(0);
  });

  it("propagates a Sheets failure when appending the lead itself", async () => {
    const tables = createTables();
    tables.leads.append = async () => {
      throw new Error("leads sheet unavailable");
    };

    await expect(submitLead(makeInput(), context, { tables, env: env() })).rejects.toThrow(
      /leads sheet unavailable/,
    );
    expect(tables.submissionKeys.rows).toHaveLength(0);
    expect(tables.followups.rows).toHaveLength(0);
    expect(tables.notifications.rows).toHaveLength(0);
  });

  it("reactivates a withdrawn lead only when the customer submits again with consent", async () => {
    const tables = createTables();
    tables.leads.rows.push({
      lead_id: "LEAD_WITHDRAWN",
      submission_id: "11111111-1111-4111-8111-111111111111",
      customer_name: "Asha Rao",
      mobile_number: "9876543210",
      enquiry_type: "callback",
      source: "organic_search",
      landing_page: "/",
      consent: "FALSE",
      consent_timestamp: "2026-12-01T10:00:00.000Z",
      consent_version: "2026-12-v1",
      stage_key: "closed",
      status: "not_interested",
      priority: "normal",
      lost_reason: "consent_withdrawn",
      request_id: "REQ_old",
      created_at: "2026-12-12T09:00:00.000Z",
      updated_at: "2026-12-12T09:30:00.000Z",
      version: 3,
    });

    const result = await submitLead(makeInput(), context, { tables, env: env() });

    expect(result.outcome).toBe("repeat_enquiry");
    expect(tables.leads.rows[0]).toMatchObject({
      lead_id: "LEAD_WITHDRAWN",
      consent: "TRUE",
      status: "callback_pending",
      stage_key: "new",
    });
    expect(tables.consentLogs.rows).toHaveLength(1);
    expect(tables.consentLogs.rows[0]!.lead_id).toBe("LEAD_WITHDRAWN");
  });
});
