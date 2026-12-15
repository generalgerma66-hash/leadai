import { describe, expect, it, vi } from "vitest";

import { parseServerEnv, type ServerEnv } from "@/config/env";
import type { Principal } from "@/lib/auth/guards";
import { InMemoryAuditRepository } from "@/lib/audit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import type { SheetRepository } from "@/lib/google-sheets/repository";

import { authenticateStaff } from "@/features/auth/auth.service";
import {
  requestPasswordReset,
  resetPasswordWithToken,
  type PasswordResetDeps,
} from "@/features/auth/password-reset.service";
import { submitLead } from "@/features/leads/lead.service";
import { leadSubmissionSchema } from "@/features/leads/lead.schema";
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
import { saveMedia } from "@/features/media/media.service";
import { deleteLeadForPrivacy } from "@/features/privacy/privacy.service";
import { getAnalyticsDashboard, type AnalyticsServiceDeps } from "@/features/analytics/analytics.service";
import type { AppointmentRow } from "@/lib/google-sheets/appointments";
import type { BrandRow } from "@/lib/google-sheets/brands";
import type { ProductRow } from "@/lib/google-sheets/products";
import type { UserRow } from "@/lib/google-sheets/users";
import type { PasswordResetTokenRow } from "@/lib/google-sheets/password-reset-tokens";
import { assertSameOrigin, isSameOriginRequest, readLimitedBytes } from "@/lib/security/http";

const NOW = Date.parse("2026-12-13T10:00:00.000Z");

const baseEnvSource: Record<string, string> = {
  APP_URL: "https://hearlead.example",
  SESSION_SECRET: "s".repeat(40),
  CRON_SECRET: "c".repeat(20),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "svc@example.iam.gserviceaccount.com",
  GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",
  SHEETS_SPREADSHEET_ID: "spreadsheet-id",
  TIGRIS_ACCESS_KEY_ID: "access-key",
  TIGRIS_SECRET_ACCESS_KEY: "secret-key",
  TIGRIS_BUCKET_NAME: "hearlead",
  TIGRIS_BUCKET_PUBLIC: "hearlead-public",
  TIGRIS_BUCKET_PRIVATE: "hearlead-private",
};

function env(overrides: Record<string, string> = {}): ServerEnv {
  return parseServerEnv({ ...baseEnvSource, ...overrides });
}

function fakeRepository<T extends object>(idKey: keyof T, seed: T[] = []) {
  const rows = [...seed];
  const idOf = (row: T) => String((row as Record<string, unknown>)[idKey as string]);
  const repo = {
    rows,
    worksheet: "Test" as never,
    list: async () => [...rows],
    findById: async (id: string) => rows.find((row) => idOf(row) === id),
    findOne: async (predicate: (row: T) => boolean) => rows.find(predicate),
    filter: async (predicate: (row: T) => boolean) => rows.filter(predicate),
    exists: async (predicate: (row: T) => boolean) => rows.some(predicate),
    findDuplicate: async (predicate: (row: T) => boolean) => rows.find(predicate),
    count: async () => rows.length,
    create: async (record: T) => {
      rows.push(record);
      return record;
    },
    createMany: async (records: T[]) => {
      rows.push(...records);
      return records;
    },
    update: async (id: string, patch: Partial<T>) => {
      const row = rows.find((item) => idOf(item) === id);
      if (!row) throw new Error(`Missing row ${id}`);
      Object.assign(row, patch);
      return row;
    },
  };
  return repo as unknown as SheetRepository<T> & { rows: T[] };
}

function userRow(overrides: Partial<UserRow> = {}): UserRow {
  return {
    user_id: "USR_1",
    name: "Admin User",
    email: "admin@hearlead.example",
    role: "super_admin",
    password_hash: "x",
    status: "active",
    session_version: 2,
    failed_login_count: 0,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    version: 1,
    ...overrides,
  };
}

describe("same-origin CSRF checks and body limits", () => {
  it("allows matching Origin and rejects missing or foreign origins for authenticated mutations", () => {
    const same = new Request("https://hearlead.example/api/upload", {
      method: "POST",
      headers: { origin: "https://hearlead.example" },
    });
    const missing = new Request("https://hearlead.example/api/upload", { method: "POST" });
    const foreign = new Request("https://hearlead.example/api/upload", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    const crossSite = new Request("https://hearlead.example/api/upload", {
      method: "POST",
      headers: { origin: "https://hearlead.example", "sec-fetch-site": "cross-site" },
    });

    expect(isSameOriginRequest(same)).toBe(true);
    expect(isSameOriginRequest(missing)).toBe(false);
    expect(isSameOriginRequest(missing, { allowMissingOrigin: true })).toBe(true);
    expect(isSameOriginRequest(foreign)).toBe(false);
    expect(isSameOriginRequest(crossSite)).toBe(false);
    expect(() => assertSameOrigin(foreign)).toThrow(ForbiddenError);
  });

  it("enforces streamed request-body byte caps", async () => {
    const ok = new Request("https://hearlead.example/api/leads", {
      method: "POST",
      body: "12345",
    });
    expect(await readLimitedBytes(ok, 5)).toHaveLength(5);

    const tooBig = new Request("https://hearlead.example/api/leads", {
      method: "POST",
      body: "123456",
    });
    expect(await readLimitedBytes(tooBig, 5)).toBeNull();
  });
});

describe("password reset security", () => {
  it("stores only token hashes, delivers once, and revokes sessions on reset", async () => {
    const passwordHash = await hashPassword("old-password-123");
    const users = fakeRepository<UserRow>("user_id", [userRow({ password_hash: passwordHash })]);
    const tokens = fakeRepository<PasswordResetTokenRow>("reset_id", []);
    const audits = new InMemoryAuditRepository();
    const sent: Array<{ to: string; subject: string; text: string; html?: string }> = [];
    const deps = {
      users,
      tokens,
      audits,
      env: env(),
      now: () => NOW,
      sendEmail: async (input: (typeof sent)[number]) => {
        sent.push(input);
        return true;
      },
    };

    const unknown = await requestPasswordReset("nobody@hearlead.example", {}, deps);
    expect(unknown.delivered).toBe(false);
    expect(sent).toHaveLength(0);
    expect(tokens.rows).toHaveLength(0);

    const requested = await requestPasswordReset("admin@hearlead.example", { ip: "203.0.113.9" }, deps);
    expect(requested.delivered).toBe(true);
    expect(sent).toHaveLength(1);
    expect(tokens.rows).toHaveLength(1);
    expect(tokens.rows[0]?.token_hash).toHaveLength(64);
    expect(tokens.rows[0]?.token_hash).not.toContain("token");

    const token = sent[0]?.html?.match(/token=([A-Za-z0-9_-]+)/)?.[1];
    expect(token).toBeTruthy();
    expect(sent[0]?.html).not.toContain(passwordHash);

    await resetPasswordWithToken(token!, "new-password-456", deps);
    const updated = users.rows[0]!;
    expect(updated.session_version).toBe(3);
    await expect(verifyPassword("new-password-456", updated.password_hash)).resolves.toBe(true);
    await expect(resetPasswordWithToken(token!, "another-password-789", deps)).rejects.toThrow(ValidationError);
    expect(audits.rows.map((row) => row.action)).toContain("auth.password_reset_completed");
  });

  it("rejects expired reset tokens", async () => {
    const users = fakeRepository<UserRow>("user_id", [userRow()]);
    const tokens = fakeRepository<PasswordResetTokenRow>("reset_id", []);
    let current = NOW;
    const deps: PasswordResetDeps = {
      users,
      tokens,
      env: env(),
      now: () => current,
      sendEmail: async () => true,
    };
    let capturedHtml = "";
    deps.sendEmail = async (input: { html?: string }) => {
      capturedHtml = input.html ?? "";
      return true;
    };
    await requestPasswordReset("admin@hearlead.example", {}, deps);
    const token = capturedHtml.match(/token=([A-Za-z0-9_-]+)/)?.[1];
    current = NOW + 31 * 60_000;
    await expect(resetPasswordWithToken(token!, "new-password-456", deps)).rejects.toThrow(ValidationError);
  });
});

describe("authentication lockout and audit", () => {
  it("locks after repeated failures and audits outcomes", async () => {
    const users = fakeRepository<UserRow>("user_id", [
      userRow({ password_hash: await hashPassword("correct-password-123") }),
    ]);
    const audits = new InMemoryAuditRepository();
    const deps = { users, audits, env: env(), now: () => NOW };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await authenticateStaff("admin@hearlead.example", "wrong-password", deps);
      expect(result.ok).toBe(false);
    }
    expect(users.rows[0]?.failed_login_count).toBe(5);
    expect(users.rows[0]?.locked_until).toBeTruthy();

    const locked = await authenticateStaff("admin@hearlead.example", "correct-password-123", deps);
    expect(locked).toMatchObject({ ok: false, reason: "locked" });
    expect(audits.rows.filter((row) => row.action === "auth.login_failure").length).toBeGreaterThanOrEqual(5);
  });
});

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
      if (!row) throw new Error("missing row");
      Object.assign(row, patch);
      return row;
    },
  };
}

function makeLeadTables(): LeadTables & {
  leads: LeadTable<LeadRow> & { rows: LeadRow[] };
  followups: LeadTable<FollowupRow> & { rows: FollowupRow[] };
  consentLogs: LeadTable<ConsentLogRow> & { rows: ConsentLogRow[] };
  activities: LeadTable<LeadActivityRow> & { rows: LeadActivityRow[] };
} {
  const lead: LeadRow = {
    lead_id: "LEAD_1",
    submission_id: "11111111-1111-4111-8111-111111111111",
    customer_name: "Private Customer",
    mobile_number: "9876543210",
    city: "Pune",
    state: "Maharashtra",
    enquiry_type: "callback",
    product_interest: "Aria RIC",
    source: "organic_search",
    landing_page: "/book-callback",
    consent: "TRUE",
    consent_timestamp: "2026-12-13T04:00:00.000Z",
    consent_version: "2026-12-v1",
    message: "Please call me",
    stage_key: "new",
    status: "callback_pending",
    priority: "normal",
    assigned_to: "USR_SALES",
    request_id: "REQ_1",
    created_at: "2026-12-13T04:00:00.000Z",
    updated_at: "2026-12-13T04:00:00.000Z",
    version: 1,
  };
  return {
    leads: leadTable<LeadRow>("lead_id", [lead]),
    submissionKeys: leadTable<SubmissionKeyRow>("id"),
    activities: leadTable<LeadActivityRow>("activity_id"),
    notifications: leadTable<NotificationRow>("notification_id"),
    consentLogs: leadTable<ConsentLogRow>("consent_id", [
      {
        consent_id: "CONS_1",
        lead_id: "LEAD_1",
        consent_purpose: "callback",
        consent_text_version: "2026-12-v1",
        consent_timestamp: "2026-12-13T04:00:00.000Z",
        source: "public_form",
      },
    ]),
    followups: leadTable<FollowupRow>("followup_id", [
      {
        followup_id: "FUP_1",
        lead_id: "LEAD_1",
        assigned_to: "USR_SALES",
        due_date: "2026-12-14T04:00:00.000Z",
        status: "pending",
        created_at: "2026-12-13T04:00:00.000Z",
        updated_at: "2026-12-13T04:00:00.000Z",
      },
    ]),
  } as LeadTables & {
    leads: LeadTable<LeadRow> & { rows: LeadRow[] };
    followups: LeadTable<FollowupRow> & { rows: FollowupRow[] };
    consentLogs: LeadTable<ConsentLogRow> & { rows: ConsentLogRow[] };
    activities: LeadTable<LeadActivityRow> & { rows: LeadActivityRow[] };
  };
}

describe("critical failure scenarios", () => {
  it("propagates Google Sheets unavailability instead of pretending a lead was saved", async () => {
    const tables = makeLeadTables();
    tables.submissionKeys.list = async () => {
      throw new Error("Sheets unavailable");
    };
    const input = leadSubmissionSchema.parse({
      name: "Asha Rao",
      mobile: "9876543210",
      consent: true,
      submissionId: crypto.randomUUID(),
    });
    await expect(
      submitLead(input, { requestId: "REQ_1", now: NOW }, { tables, env: env(), now: () => NOW }),
    ).rejects.toThrow(/Sheets unavailable/);
    expect(tables.leads.rows).toHaveLength(1); // only the seeded row; no new lead was appended
  });

  it("propagates Tigris upload failures without writing media metadata", async () => {
    const editor: Principal = { id: "USR_EDITOR", role: "content_editor" };
    const store = {
      create: vi.fn(async () => {
        throw new Error("should not be called");
      }),
      findById: async () => undefined,
      findByKey: async () => undefined,
      list: async () => [],
      archive: async () => {
        throw new Error("unused");
      },
    };
    await expect(
      saveMedia(
        editor,
        {
          folder: "products",
          file: {
            name: "x.png",
            type: "image/png",
            size: 4,
            slice: () => ({ arrayBuffer: async () => new ArrayBuffer(4) }),
            arrayBuffer: async () => new ArrayBuffer(4),
          },
        },
        {
          store: store as never,
          storeObject: async () => {
            throw new Error("Tigris unavailable");
          },
          audits: new InMemoryAuditRepository(),
          now: () => NOW,
        },
      ),
    ).rejects.toThrow(/Tigris unavailable/);
    expect(store.create).not.toHaveBeenCalled();
  });

  it("marks Search Console unavailable without fabricating organic metrics", async () => {
    const deps: AnalyticsServiceDeps = {
      leads: fakeRepository<LeadRow>("lead_id", []),
      followups: fakeRepository<FollowupRow>("followup_id", []),
      appointments: fakeRepository<AppointmentRow>("appointment_id", []),
      activities: { list: async () => [] } as unknown as LeadTable<LeadActivityRow>,
      products: fakeRepository<ProductRow>("product_id", []),
      brands: fakeRepository<BrandRow>("brand_id", []),
      users: fakeRepository<UserRow>("user_id", []),
      ga4Config: { enabled: false, propertyId: "", cacheTtlMs: 0 },
      now: () => NOW,
      cache: new Map(),
      cacheTtlMs: 0,
    };
    const dashboard = await getAnalyticsDashboard({ id: "USR_ADMIN", role: "super_admin" }, { range: "last_30_days" }, deps);
    expect(dashboard.organic.ga4.status).toBe("not_configured");
    expect(dashboard.leadMetrics.totalEnquiries).toBe(0);
  });
});

describe("privacy deletion", () => {
  it("anonymises lead PII, cancels follow-ups, records consent withdrawal, and audits", async () => {
    const tables = makeLeadTables() as ReturnType<typeof makeLeadTables>;
    const audits = new InMemoryAuditRepository();
    const manager: Principal = { id: "USR_MANAGER", role: "sales_manager" };

    const result = await deleteLeadForPrivacy(manager, "LEAD_1", {
      tables,
      audits,
      now: () => NOW,
    });

    expect(result.anonymised).toBe(true);
    const lead = tables.leads.rows[0]!;
    expect(lead.customer_name).toBe("Deleted customer");
    expect(lead.mobile_number).toBe("");
    expect(lead.message).toBe("");
    expect(lead.city).toBe("");
    expect(lead.archived_at).toBeTruthy();
    expect(lead.consent).toBe("FALSE");
    expect(tables.followups.rows[0]?.status).toBe("cancelled");
    expect(tables.consentLogs.rows.some((row) => row.withdrawn_at)).toBe(true);
    expect(audits.rows.some((row) => row.action === "lead.privacy_deleted")).toBe(true);
    expect(JSON.stringify(audits.rows)).not.toContain("9876543210");
  });

  it("denies privacy deletion to sales executives", async () => {
    const tables = makeLeadTables();
    await expect(
      deleteLeadForPrivacy({ id: "USR_SALES", role: "sales_executive" }, "LEAD_1", { tables, now: () => NOW }),
    ).rejects.toThrow(ForbiddenError);
  });
});

describe("security headers", () => {
  it("configures CSP and baseline browser protections", async () => {
    const config = (await import("../../next.config")).default as {
      poweredByHeader?: boolean;
      headers?: () => Promise<Array<{ source: string; headers: Array<{ key: string; value: string }> }>>;
    };
    expect(config.poweredByHeader).toBe(false);
    const groups = await config.headers?.();
    const headers = groups?.flatMap((group) => group.headers) ?? [];
    const byKey = new Map(headers.map((header) => [header.key.toLowerCase(), header.value]));
    expect(byKey.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(byKey.get("content-security-policy")).toContain("object-src 'none'");
    expect(byKey.get("x-content-type-options")).toBe("nosniff");
    expect(byKey.get("referrer-policy")).toContain("strict-origin-when-cross-origin");
    expect(byKey.get("permissions-policy")).toContain("microphone=()");
    expect(byKey.get("x-frame-options")).toBe("DENY");
  });
});
