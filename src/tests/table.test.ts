import { describe, expect, it } from "vitest";

import { ConflictError, ConfigurationError, NotFoundError } from "@/lib/errors";
import type { SheetsApi } from "@/lib/sheets/client";
import { getWorksheetHeaders } from "@/lib/sheets/schema";
import { createSheetTable } from "@/lib/sheets/table";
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
    if (rows) this.sheets.set(range, rows.slice(0, 1));
  }

  async getSheetTitles(): Promise<string[]> {
    return [...this.sheets.keys()];
  }

  async addSheet(title: string): Promise<void> {
    if (!this.sheets.has(title)) this.sheets.set(title, []);
  }
}

interface TestUser {
  user_id: string;
  version?: number;
  name?: string;
  status?: string;
}

const headers = getWorksheetHeaders("Users");
const options = { enableCache: false, idColumn: "user_id" } as const;

function seedUsers(): FakeSheets {
  const record = { user_id: "USR_1", name: "Asha", status: "active", version: 2 };
  return new FakeSheets({ Users: [[...headers], recordToRow(headers, record)] });
}

describe("SheetTable", () => {
  it("lists and finds records by id", async () => {
    const table = createSheetTable<TestUser>(seedUsers(), "Users", options);
    const users = await table.list();
    expect(users).toHaveLength(1);
    expect(users[0]?.name).toBe("Asha");

    const found = await table.findById("USR_1");
    expect(found?.user_id).toBe("USR_1");
    expect(await table.findById("USR_missing")).toBeUndefined();
  });

  it("appends a record", async () => {
    const table = createSheetTable<TestUser>(seedUsers(), "Users", options);
    await table.append({ user_id: "USR_2", name: "Ravi", version: 1 });
    const users = await table.list();
    expect(users.map((user) => user.user_id)).toContain("USR_2");
  });

  it("updates with optimistic concurrency", async () => {
    const table = createSheetTable<TestUser>(seedUsers(), "Users", options);
    const updated = await table.updateById("USR_1", { name: "Asha R." }, { expectedVersion: 2 });
    expect(updated.name).toBe("Asha R.");
    expect(Number(updated.version)).toBe(3);

    const reloaded = await table.findById("USR_1");
    expect(reloaded?.name).toBe("Asha R.");
    expect(Number(reloaded?.version)).toBe(3);
  });

  it("throws on a stale version", async () => {
    const table = createSheetTable<TestUser>(seedUsers(), "Users", options);
    await expect(
      table.updateById("USR_1", { name: "Nope" }, { expectedVersion: 99 }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("throws when the record is missing", async () => {
    const table = createSheetTable<TestUser>(seedUsers(), "Users", options);
    await expect(table.updateById("USR_missing", { name: "Nope" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("fails clearly on header mismatch", async () => {
    const broken = new FakeSheets({ Users: [["wrong", "headers"]] });
    const table = createSheetTable<TestUser>(broken, "Users", options);
    await expect(table.list()).rejects.toBeInstanceOf(ConfigurationError);
  });
});
