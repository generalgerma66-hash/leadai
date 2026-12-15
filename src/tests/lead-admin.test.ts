import { describe, expect, it } from "vitest";

import type { Principal } from "@/lib/auth/guards";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  addLeadActivity,
  exportLeads,
  getLeadDetails,
  getPipelineLeads,
  listLeads,
  listLeadSources,
  updateLead,
} from "@/features/leads/lead-admin.service";
import {
  leadActivityCreateSchema,
  leadListQuerySchema,
  leadPatchSchema,
} from "@/features/leads/lead-admin.schema";
import type {
  ConsentLogRow,
  FollowupRow,
  LeadActivityRow,
  LeadRow,
  LeadTable,
  LeadTables,
  NotificationRow,
  SubmissionKeyRow,
} from "@/features/leads/lead.types";

const NOW = Date.parse("2026-12-12T12:00:00.000Z");
const NOW_ISO = new Date(NOW).toISOString();

const superAdmin: Principal = { id: "USR_ADMIN", role: "super_admin" };
const salesManager: Principal = { id: "USR_MANAGER", role: "sales_manager" };
const executive: Principal = { id: "USR_EXEC_1", role: "sales_executive" };
const editor: Principal = { id: "USR_EDITOR", role: "content_editor" };

type FakeTable<T> = LeadTable<T> & { rows: T[] };

function recordId(record: unknown): string | undefined {
  if (typeof record !== "object" || record === null) return undefined;
  const item = record as Record<string, unknown>;
  for (const key of ["consent_id", "followup_id", "notification_id", "activity_id", "lead_id", "id"]) {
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
    updateById: async (id: string, patch: Partial<T>, options?: { expectedVersion?: number }) => {
      const row = rows.find((item) => recordId(item) === id);
      if (!row) throw new NotFoundError("Missing row");
      const versioned = row as { version?: unknown };
      if (
        options?.expectedVersion !== undefined &&
        versioned.version !== undefined &&
        Number(versioned.version) !== options.expectedVersion
      ) {
        throw new ConflictError();
      }
      Object.assign(row, patch);
      if (versioned.version !== undefined) versioned.version = Number(versioned.version) + 1;
      return row;
    },
  };
}

function lead(overrides: Partial<LeadRow> = {}): LeadRow {
  return {
    lead_id: "LEAD_1",
    submission_id: "11111111-1111-4111-8111-111111111111",
    customer_name: "Asha Rao",
    mobile_number: "9876543210",
    city: "Pune",
    state: "Maharashtra",
    enquiry_type: "callback",
    source: "organic_search",
    landing_page: "/products/alpha-ric",
    consent: "TRUE",
    consent_timestamp: "2026-12-12T10:00:00.000Z",
    consent_version: "2026-12-v1",
    stage_key: "new",
    status: "callback_pending",
    priority: "normal",
    assigned_to: "USR_EXEC_1",
    request_id: "REQ_1",
    created_at: "2026-12-12T10:00:00.000Z",
    updated_at: "2026-12-12T10:00:00.000Z",
    version: 1,
    ...overrides,
  };
}

interface TestLeadTables extends LeadTables {
  leads: FakeTable<LeadRow>;
  submissionKeys: FakeTable<SubmissionKeyRow>;
  activities: FakeTable<LeadActivityRow>;
  notifications: FakeTable<NotificationRow>;
  consentLogs: FakeTable<ConsentLogRow>;
  followups: FakeTable<FollowupRow>;
}

function createTables(): TestLeadTables {
  return {
    leads: createTable<LeadRow>(),
    submissionKeys: createTable<SubmissionKeyRow>(),
    activities: createTable<LeadActivityRow>(),
    notifications: createTable<NotificationRow>(),
    consentLogs: createTable<ConsentLogRow>(),
    followups: createTable<FollowupRow>(),
  };
}

function seedTables(): TestLeadTables {
  const tables = createTables();
  tables.leads.rows.push(
    lead(),
    lead({
      lead_id: "LEAD_2",
      submission_id: "22222222-2222-4222-8222-222222222222",
      customer_name: "Ravi Mehta",
      mobile_number: "9876543211",
      city: "Mumbai",
      assigned_to: "USR_EXEC_2",
      status: "contacted",
      stage_key: "contacted",
      created_at: "2026-12-12T11:00:00.000Z",
      updated_at: "2026-12-12T11:00:00.000Z",
      version: 2,
    }),
    lead({
      lead_id: "LEAD_ARCHIVED",
      submission_id: "33333333-3333-4333-8333-333333333333",
      assigned_to: "USR_EXEC_1",
      archived_at: NOW_ISO,
    }),
  );
  tables.consentLogs.rows.push({
    consent_id: "CONS_1",
    lead_id: "LEAD_1",
    consent_purpose: "callback",
    consent_text_version: "2026-12-v1",
    consent_timestamp: "2026-12-12T10:00:00.000Z",
    source: "public_form",
  });
  tables.followups.rows.push({
    followup_id: "FUP_1",
    lead_id: "LEAD_1",
    assigned_to: "",
    channel: "phone",
    priority: "normal",
    due_date: NOW_ISO,
    reminder_type: "callback",
    status: "pending",
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    version: 1,
  });
  return tables;
}

describe("listLeads", () => {
  it("returns visible leads newest first for all-scope roles", async () => {
    const tables = seedTables();
    const result = await listLeads(superAdmin, leadListQuerySchema.parse({}), { tables });

    expect(result.total).toBe(2);
    expect(result.items.map((item) => item.lead_id)).toEqual(["LEAD_2", "LEAD_1"]);
  });

  it("filters by status, assignee and search text", async () => {
    const tables = seedTables();

    const contacted = await listLeads(
      salesManager,
      leadListQuerySchema.parse({ status: "contacted" }),
      { tables },
    );
    expect(contacted.items.map((item) => item.lead_id)).toEqual(["LEAD_2"]);

    const byMobile = await listLeads(salesManager, leadListQuerySchema.parse({ q: "9876543210" }), {
      tables,
    });
    expect(byMobile.items.map((item) => item.lead_id)).toEqual(["LEAD_1"]);

    const byAssignee = await listLeads(
      salesManager,
      leadListQuerySchema.parse({ assignedTo: "USR_EXEC_2" }),
      { tables },
    );
    expect(byAssignee.items.map((item) => item.lead_id)).toEqual(["LEAD_2"]);
  });

  it("scopes sales executives to their assigned leads only", async () => {
    const tables = seedTables();
    const result = await listLeads(executive, leadListQuerySchema.parse({}), { tables });

    expect(result.items.map((item) => item.lead_id)).toEqual(["LEAD_1"]);
    await expect(getLeadDetails(executive, "LEAD_2", { tables })).rejects.toBeInstanceOf(NotFoundError);
    await expect(getLeadDetails(editor, "LEAD_1", { tables })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("getLeadDetails", () => {
  it("returns lead with activities, consent logs and follow-ups", async () => {
    const tables = seedTables();
    const details = await getLeadDetails(salesManager, "LEAD_1", { tables });

    expect(details.lead.lead_id).toBe("LEAD_1");
    expect(details.consentLogs).toHaveLength(1);
    expect(details.followups).toHaveLength(1);
  });
});

describe("updateLead", () => {
  it("updates status, stage and last-contacted time", async () => {
    const tables = seedTables();
    const updated = await updateLead(
      executive,
      "LEAD_1",
      leadPatchSchema.parse({ status: "contacted", expectedVersion: 1 }),
      { tables, now: () => NOW },
    );

    expect(updated).toMatchObject({
      status: "contacted",
      stage_key: "contacted",
      last_contacted_at: NOW_ISO,
      updated_by: "USR_EXEC_1",
      version: 2,
    });
  });

  it("requires assignment permission for assignee changes and allows conversion with permission", async () => {
    const tables = seedTables();

    await expect(
      updateLead(executive, "LEAD_1", leadPatchSchema.parse({ assignedTo: "USR_EXEC_2" }), {
        tables,
        now: () => NOW,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      updateLead(executive, "LEAD_1", leadPatchSchema.parse({ status: "converted" }), {
        tables,
        now: () => NOW,
      }),
    ).resolves.toMatchObject({ status: "converted", stage_key: "converted" });

    await expect(
      updateLead(salesManager, "LEAD_1", leadPatchSchema.parse({ assignedTo: "USR_EXEC_2" }), {
        tables,
        now: () => NOW,
      }),
    ).resolves.toMatchObject({ assigned_to: "USR_EXEC_2" });
  });

  it("withdraws consent, cancels pending follow-ups and records an activity", async () => {
    const tables = seedTables();
    const updated = await updateLead(
      salesManager,
      "LEAD_1",
      leadPatchSchema.parse({ withdrawConsent: true }),
      { tables, now: () => NOW },
    );

    expect(updated).toMatchObject({
      consent: "FALSE",
      status: "not_interested",
      stage_key: "closed",
      lost_reason: "consent_withdrawn",
    });
    expect(tables.consentLogs.rows[0]).toMatchObject({ withdrawn_at: NOW_ISO });
    expect(tables.followups.rows[0]).toMatchObject({
      status: "cancelled",
      outcome: "do_not_contact",
      completed_at: NOW_ISO,
    });
    expect(tables.activities.rows).toHaveLength(1);
    expect(tables.activities.rows[0]).toMatchObject({
      activity_type: "consent_withdrawn",
      outcome: "do_not_contact",
      performed_by: "USR_MANAGER",
    });
  });
});

describe("extended filters, pipeline and export", () => {
  it("filters by state, city, source and created date", async () => {
    const tables = seedTables();
    tables.leads.rows.push(
      lead({
        lead_id: "LEAD_3",
        submission_id: "44444444-4444-4444-8444-444444444444",
        customer_name: "Meera Nair",
        mobile_number: "9876543212",
        city: "Kochi",
        state: "Kerala",
        source: "google_ads",
        created_at: "2026-11-01T09:00:00.000Z",
      }),
    );

    const byState = await listLeads(
      salesManager,
      leadListQuerySchema.parse({ state: "kerala" }),
      { tables },
    );
    expect(byState.items.map((item) => item.lead_id)).toEqual(["LEAD_3"]);

    const byCity = await listLeads(salesManager, leadListQuerySchema.parse({ city: "pune" }), {
      tables,
    });
    expect(byCity.items.map((item) => item.lead_id)).toEqual(["LEAD_1"]);

    const bySource = await listLeads(
      salesManager,
      leadListQuerySchema.parse({ source: "google_ads" }),
      { tables },
    );
    expect(bySource.items.map((item) => item.lead_id)).toEqual(["LEAD_3"]);

    const byDate = await listLeads(
      salesManager,
      leadListQuerySchema.parse({ dateFrom: "2026-12-01", dateTo: "2026-12-12" }),
      { tables },
    );
    expect(byDate.items.map((item) => item.lead_id).sort()).toEqual(["LEAD_1", "LEAD_2"]);
  });

  it("lists distinct sources within the caller's scope", async () => {
    const tables = seedTables();
    expect(await listLeadSources(executive, { tables })).toEqual(["organic_search"]);
    await expect(listLeadSources(editor, { tables })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("returns all scoped pipeline leads and enforces pipeline:read", async () => {
    const tables = seedTables();
    const pipeline = await getPipelineLeads(salesManager, { tables });
    expect(pipeline.map((item) => item.lead_id)).toEqual(["LEAD_2", "LEAD_1"]);

    const scoped = await getPipelineLeads(executive, { tables });
    expect(scoped.map((item) => item.lead_id)).toEqual(["LEAD_1"]);

    await expect(getPipelineLeads(editor, { tables })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("exports filtered leads and requires export permission", async () => {
    const tables = seedTables();
    const exported = await exportLeads(
      salesManager,
      leadListQuerySchema.parse({ status: "callback_pending" }),
      { tables },
    );
    expect(exported.map((item) => item.lead_id)).toEqual(["LEAD_1"]);

    await expect(
      exportLeads(salesManager, leadListQuerySchema.parse({}), { tables }),
    ).resolves.toHaveLength(2);
    await expect(
      exportLeads(executive, leadListQuerySchema.parse({}), { tables }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      exportLeads(editor, leadListQuerySchema.parse({}), { tables }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("addLeadActivity", () => {
  it("records a call and moves a pending lead to contacted", async () => {
    const tables = seedTables();
    const activity = await addLeadActivity(
      executive,
      "LEAD_1",
      leadActivityCreateSchema.parse({ activityType: "call", description: "Spoke to customer" }),
      { tables, now: () => NOW },
    );

    expect(activity).toMatchObject({
      lead_id: "LEAD_1",
      activity_type: "call",
      direction: "outbound",
      channel: "phone",
      performed_by: "USR_EXEC_1",
    });
    expect(tables.leads.rows[0]).toMatchObject({
      status: "contacted",
      stage_key: "contacted",
      last_contacted_at: NOW_ISO,
    });
  });

  it("enforces scope and write permission", async () => {
    const tables = seedTables();

    await expect(
      addLeadActivity(
        executive,
        "LEAD_2",
        leadActivityCreateSchema.parse({ activityType: "note", description: "Private note" }),
        { tables, now: () => NOW },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      addLeadActivity(
        editor,
        "LEAD_1",
        leadActivityCreateSchema.parse({ activityType: "note", description: "Private note" }),
        { tables, now: () => NOW },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
