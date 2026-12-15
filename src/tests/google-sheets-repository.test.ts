import { describe, expect, it } from "vitest";

import { ConflictError } from "@/lib/errors";
import { createRepository } from "@/lib/google-sheets/repository";
import type { SheetsApi } from "@/lib/sheets/client";
import { getWorksheetHeaders } from "@/lib/sheets/schema";
import { recordToRow } from "@/lib/sheets/values";

class FakeSheets implements SheetsApi {
  readonly sheets = new Map<string, string[][]>();

  constructor(seed: Record<string, string[][]>) {
    for (const [name, rows] of Object.entries(seed)) {
      this.sheets.set(name, rows.map((row) => [...row]));
    }
  }

  async getValues(range: string): Promise<string[][]> {
    return (this.sheets.get(range) ?? []).map((row) => [...row]);
  }
  async batchGet(ranges: string[]): Promise<string[][][]> {
    return ranges.map((range) => this.sheets.get(range) ?? []);
  }
  async append(range: string, values: string[][]): Promise<void> {
    const rows = this.sheets.get(range) ?? [];
    rows.push(...values.map((row) => [...row]));
    this.sheets.set(range, rows);
  }
  async update(range: string, values: string[][]): Promise<void> {
    const match = /^'([^']+)'!A(\d+):/.exec(range);
    if (!match) throw new Error(`Unexpected range: ${range}`);
    const [, name, rowNumber] = match;
    const rows = this.sheets.get(name);
    if (!rows) throw new Error(`Missing worksheet: ${name}`);
    rows[Number(rowNumber) - 1] = [...values[0]];
  }
  async batchUpdate(data: { range: string; values: string[][] }[]): Promise<void> {
    for (const entry of data) await this.update(entry.range, entry.values);
  }
  async clear(range: string): Promise<void> {
    const rows = this.sheets.get(range);
    if (rows) this.sheets.set(range, [rows[0] ?? []]);
  }
  async getSheetTitles(): Promise<string[]> {
    return [...this.sheets.keys()];
  }
  async addSheet(title: string): Promise<void> {
    if (!this.sheets.has(title)) this.sheets.set(title, []);
  }
}

interface LeadRow {
  lead_id: string;
  customer_name: string;
  mobile_number: string;
  status: string;
  version?: number;
}

const leadHeaders = getWorksheetHeaders("Leads");

function seed(records: LeadRow[]): FakeSheets {
  return new FakeSheets({
    Leads: [[...leadHeaders], ...records.map((record) => recordToRow(leadHeaders, record as unknown as Record<string, unknown>))],
  });
}

function leadsRepo(api: SheetsApi) {
  return createRepository<LeadRow>(api, {
    worksheet: "Leads",
    idColumn: "lead_id",
    options: { enableCache: false },
  });
}

describe("SheetRepository", () => {
  it("lists, finds, filters and pages records", async () => {
    const api = seed([
      { lead_id: "LEAD_1", customer_name: "Asha", mobile_number: "9876543210", status: "open" },
      { lead_id: "LEAD_2", customer_name: "Ravi", mobile_number: "9876543211", status: "won" },
      { lead_id: "LEAD_3", customer_name: "Meera", mobile_number: "9876543212", status: "open" },
    ]);
    const repo = leadsRepo(api);

    expect(await repo.count()).toBe(3);
    expect((await repo.findById("LEAD_2"))?.customer_name).toBe("Ravi");
    expect(await repo.findById("LEAD_missing")).toBeUndefined();

    const open = await repo.filter((lead) => lead.status === "open");
    expect(open.map((lead) => lead.lead_id)).toEqual(["LEAD_1", "LEAD_3"]);
    expect(await repo.exists((lead) => lead.mobile_number === "9876543211")).toBe(true);

    const page1 = await repo.page(1, 2);
    expect(page1.items).toHaveLength(2);
    expect(page1.total).toBe(3);
    expect(page1.totalPages).toBe(2);
    const page2 = await repo.page(2, 2);
    expect(page2.items).toHaveLength(1);
  });

  it("creates, updates with optimistic concurrency and detects duplicates", async () => {
    const api = seed([]);
    const repo = leadsRepo(api);

    await repo.create({
      lead_id: "LEAD_1",
      customer_name: "Asha",
      mobile_number: "9876543210",
      status: "open",
      version: 1,
    });

    const dup = await repo.findDuplicate((lead) => lead.mobile_number === "9876543210");
    expect(dup?.lead_id).toBe("LEAD_1");

    const updated = await repo.update("LEAD_1", { status: "won" }, { expectedVersion: 1 });
    expect(updated.status).toBe("won");
    expect(Number(updated.version)).toBe(2);

    await expect(
      repo.update("LEAD_1", { status: "lost" }, { expectedVersion: 1 }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("uses the configured primary-key column", async () => {
    const userHeaders = getWorksheetHeaders("Users");
    const api = new FakeSheets({
      Users: [
        [...userHeaders],
        recordToRow(userHeaders, {
          user_id: "USR_1",
          name: "Asha",
          email: "asha@example.com",
          role: "super_admin",
          password_hash: "x",
          status: "active",
          created_at: "2026-12-12T00:00:00.000Z",
          updated_at: "2026-12-12T00:00:00.000Z",
          version: 1,
        }),
      ],
    });

    const repo = createRepository<{ user_id: string; email: string }>(api, {
      worksheet: "Users",
      idColumn: "user_id",
      options: { enableCache: false },
    });

    const found = await repo.findById("USR_1");
    expect(found?.email).toBe("asha@example.com");
  });
});
