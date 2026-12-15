import { describe, expect, it } from "vitest";

import type { Principal } from "@/lib/auth/guards";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import {
  createFollowup,
  listFollowups,
  updateFollowup,
  type FollowupTables,
} from "@/features/followups/followup.service";
import {
  followupCreateSchema,
  followupListQuerySchema,
  followupUpdateSchema,
} from "@/features/followups/followup.schema";
import type {
  FollowupRow,
  LeadActivityRow,
  LeadRow,
  LeadTable,
} from "@/features/leads/lead.types";

const NOW = Date.parse("2026-12-13T12:00:00.000Z");
const NOW_ISO = new Date(NOW).toISOString();

const manager: Principal = { id: "USR_MANAGER", role: "sales_manager" };
const executive: Principal = { id: "USR_EXEC_1", role: "sales_executive" };
const editor: Principal = { id: "USR_EDITOR", role: "content_editor" };

type FakeTable<T> = LeadTable<T> & { rows: T[] };

function createTable<T>(): FakeTable<T> {
  const rows: T[] = [];
  return {
    rows,
    list: async () => [...rows],
    append: async (record: T) => {
      rows.push(record);
      return record;
    },
    findById: async (id: string) => {
      const keyed = rows as Array<Record<string, unknown>>;
      return keyed.find((row) =>
        ["followup_id", "lead_id", "activity_id"].some((key) => row[key] === id),
      ) as T | undefined;
    },
    updateById: async (id: string, patch: Partial<T>) => {
      const keyed = rows as Array<Record<string, unknown>>;
      const row = keyed.find((item) =>
        ["followup_id", "lead_id", "activity_id"].some((key) => item[key] === id),
      );
      if (!row) throw new NotFoundError("Missing row");
      Object.assign(row, patch);
      return row as T;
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
    stage_key: "contacted",
    status: "contacted",
    priority: "normal",
    assigned_to: "USR_EXEC_1",
    request_id: "REQ_1",
    created_at: "2026-12-12T10:00:00.000Z",
    updated_at: "2026-12-12T10:00:00.000Z",
    version: 1,
    ...overrides,
  };
}

function followup(overrides: Partial<FollowupRow> = {}): FollowupRow {
  return {
    followup_id: "FUP_BASE",
    lead_id: "LEAD_1",
    assigned_to: "USR_EXEC_1",
    channel: "call",
    priority: "normal",
    due_date: NOW_ISO,
    reminder_type: "follow_up",
    status: "pending",
    created_at: NOW_ISO,
    updated_at: NOW_ISO,
    version: 1,
    ...overrides,
  };
}

function seedTables(): FollowupTables & {
  followups: FakeTable<FollowupRow>;
  leads: FakeTable<LeadRow>;
  activities: FakeTable<LeadActivityRow>;
} {
  const tables = {
    followups: createTable<FollowupRow>(),
    leads: createTable<LeadRow>(),
    activities: createTable<LeadActivityRow>(),
  };

  tables.leads.rows.push(
    lead(),
    lead({
      lead_id: "LEAD_2",
      submission_id: "22222222-2222-4222-8222-222222222222",
      customer_name: "Ravi Mehta",
      mobile_number: "9876543211",
      assigned_to: "USR_EXEC_2",
    }),
  );

  tables.followups.rows.push(
    followup({
      followup_id: "FUP_OVERDUE",
      due_date: "2026-12-11T06:00:00.000Z",
    }),
    followup({
      followup_id: "FUP_TODAY",
      due_date: "2026-12-13T14:00:00.000Z",
    }),
    followup({
      followup_id: "FUP_UPCOMING",
      lead_id: "LEAD_2",
      assigned_to: "USR_EXEC_2",
      due_date: "2026-12-16T06:00:00.000Z",
    }),
    followup({
      followup_id: "FUP_DONE",
      status: "completed",
      due_date: "2026-12-10T06:00:00.000Z",
    }),
  );

  return tables;
}

describe("listFollowups", () => {
  it("returns every follow-up for all-scope managers, sorted by due date", async () => {
    const tables = seedTables();
    const result = await listFollowups(manager, followupListQuerySchema.parse({}), {
      tables,
      now: () => NOW,
    });

    expect(result.map((item) => item.followup_id)).toEqual([
      "FUP_DONE",
      "FUP_OVERDUE",
      "FUP_TODAY",
      "FUP_UPCOMING",
    ]);
  });

  it("scopes sales executives to their own follow-ups or their leads", async () => {
    const tables = seedTables();
    const result = await listFollowups(executive, followupListQuerySchema.parse({}), {
      tables,
      now: () => NOW,
    });

    expect(result.map((item) => item.followup_id).sort()).toEqual([
      "FUP_DONE",
      "FUP_OVERDUE",
      "FUP_TODAY",
    ]);
  });

  it("filters the overdue, today, upcoming and completed tabs", async () => {
    const tables = seedTables();
    const ids = async (tab: string) =>
      (
        await listFollowups(manager, followupListQuerySchema.parse({ tab }), {
          tables,
          now: () => NOW,
        })
      ).map((item) => item.followup_id);

    expect(await ids("overdue")).toEqual(["FUP_OVERDUE"]);
    expect(await ids("today")).toEqual(["FUP_TODAY"]);
    expect(await ids("upcoming")).toEqual(["FUP_TODAY", "FUP_UPCOMING"]);
    expect(await ids("completed")).toEqual(["FUP_DONE"]);
  });

  it("rejects roles without the follow-ups permission", async () => {
    const tables = seedTables();
    await expect(
      listFollowups(editor, followupListQuerySchema.parse({}), { tables, now: () => NOW }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("createFollowup", () => {
  const input = followupCreateSchema.parse({
    leadId: "LEAD_1",
    dueAt: "2026-12-14T06:30:00.000Z",
    notes: "Call after 3pm",
  });

  it("creates a pending follow-up, updates the lead and logs activity", async () => {
    const tables = seedTables();
    const created = await createFollowup(manager, input, { tables, now: () => NOW });

    expect(created).toMatchObject({
      lead_id: "LEAD_1",
      assigned_to: "USR_EXEC_1",
      status: "pending",
      due_date: "2026-12-14T06:30:00.000Z",
      created_by: "USR_MANAGER",
    });
    expect(tables.leads.rows[0].next_follow_up_at).toBe("2026-12-14T06:30:00.000Z");
    expect(tables.activities.rows[0]).toMatchObject({
      lead_id: "LEAD_1",
      activity_type: "followup_scheduled",
    });
  });

  it("forces executives to keep new follow-ups assigned to themselves", async () => {
    const tables = seedTables();
    const created = await createFollowup(
      executive,
      { ...input, assignedTo: "USR_EXEC_2" },
      { tables, now: () => NOW },
    );

    expect(created.assigned_to).toBe("USR_EXEC_1");
  });

  it("refuses to schedule follow-ups on leads outside the caller's scope", async () => {
    const tables = seedTables();
    await expect(
      createFollowup(executive, { ...input, leadId: "LEAD_2" }, { tables, now: () => NOW }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("updateFollowup", () => {
  it("marks a follow-up complete and records the outcome", async () => {
    const tables = seedTables();
    const updated = await updateFollowup(
      executive,
      "FUP_TODAY",
      followupUpdateSchema.parse({ status: "completed", outcome: "Will visit clinic" }),
      { tables, now: () => NOW },
    );

    expect(updated).toMatchObject({
      status: "completed",
      outcome: "Will visit clinic",
      completed_at: NOW_ISO,
      completed_by: "USR_EXEC_1",
    });
    expect(tables.activities.rows.at(-1)).toMatchObject({
      activity_type: "followup_completed",
      outcome: "Will visit clinic",
      performed_by: "USR_EXEC_1",
    });
  });

  it("reschedules and revives a cancelled follow-up", async () => {
    const tables = seedTables();
    await updateFollowup(
      executive,
      "FUP_OVERDUE",
      followupUpdateSchema.parse({ status: "cancelled" }),
      { tables, now: () => NOW },
    );

    const updated = await updateFollowup(
      executive,
      "FUP_OVERDUE",
      followupUpdateSchema.parse({ dueAt: "2026-12-20T06:00:00.000Z" }),
      { tables, now: () => NOW },
    );

    expect(updated).toMatchObject({
      status: "pending",
      due_date: "2026-12-20T06:00:00.000Z",
    });
  });

  it("cannot touch follow-ups outside the caller's scope", async () => {
    const tables = seedTables();
    await expect(
      updateFollowup(executive, "FUP_UPCOMING", followupUpdateSchema.parse({ status: "cancelled" }), {
        tables,
        now: () => NOW,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects roles without follow-up write permission", async () => {
    const tables = seedTables();
    await expect(
      updateFollowup(manager, "FUP_TODAY", followupUpdateSchema.parse({ status: "cancelled" }), {
        tables,
        now: () => NOW,
      }),
    ).resolves.toMatchObject({ status: "cancelled" });

    await expect(
      updateFollowup(
        { id: "USR_EDITOR", role: "content_editor" },
        "FUP_TODAY",
        followupUpdateSchema.parse({ status: "cancelled" }),
        { tables, now: () => NOW },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
