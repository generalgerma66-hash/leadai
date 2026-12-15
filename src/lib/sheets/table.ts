import "server-only";

import { ConfigurationError, ConflictError, NotFoundError } from "@/lib/errors";

import { TtlCache } from "./cache";
import type { SheetsApi } from "./client";
import { assertWorksheetHeaders, getWorksheetHeaders, type WorksheetName } from "./schema";
import { parseNumber, recordToRow, rowToRecord, type SheetRecord } from "./values";

/**
 * Generic worksheet table.
 *
 * Rows are located by `id` at write time (never by permanent row number) and
 * updated with optimistic concurrency through the `version` column where the
 * worksheet has one. Updates use a single `values.update` call with `RAW`.
 */

export interface SheetRecordBase {
  id: string;
  version?: number;
}

export interface SheetTableOptions {
  enableCache?: boolean;
  cacheTtlMs?: number;
  /** Primary-key column name. Defaults to `id`. Canonical sheets use `user_id`, `lead_id`, … */
  idColumn?: string;
}

export interface LocatedRecord<T> {
  record: T;
  rowIndex: number;
  rowNumber: number;
}

function columnLetter(columnNumber: number): string {
  let value = columnNumber;
  let label = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

function quoteSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

export class SheetTable<T extends object> {
  private readonly headers: readonly string[];
  private readonly idColumn: string;
  private readonly idIndex: number;
  private readonly versionIndex: number;
  private readonly hasVersion: boolean;
  private readonly cache: TtlCache<string[][]> | null;

  constructor(
    private readonly api: SheetsApi,
    private readonly name: WorksheetName,
    options: SheetTableOptions = {},
  ) {
    this.headers = getWorksheetHeaders(name);
    this.idColumn = options.idColumn ?? "id";
    this.idIndex = this.headers.indexOf(this.idColumn);
    this.versionIndex = this.headers.indexOf("version");
    this.hasVersion = this.versionIndex !== -1;
    if (this.idIndex === -1) {
      throw new ConfigurationError(
        `Worksheet "${name}" has no "${this.idColumn}" column`,
      );
    }
    this.cache =
      options.enableCache === false
        ? null
        : new TtlCache<string[][]>({ defaultTtlMs: options.cacheTtlMs });
  }

  get worksheetName(): WorksheetName {
    return this.name;
  }

  invalidate(): void {
    this.cache?.delete(this.name);
  }

  private async loadRows(useCache: boolean): Promise<string[][]> {
    const loader = () => this.api.getValues(this.name);
    const rows = this.cache && useCache ? await this.cache.getOrSet(this.name, loader) : await loader();

    if (rows.length === 0) {
      throw new ConfigurationError(`Worksheet "${this.name}" is empty or missing`);
    }

    assertWorksheetHeaders(this.name, rows[0] ?? []);
    return rows;
  }

  private toRecord(row: readonly string[]): T {
    return rowToRecord(this.headers, row) as unknown as T;
  }

  async list(): Promise<T[]> {
    const rows = await this.loadRows(true);
    return rows
      .slice(1)
      .filter((row) => row.some((cell) => cell !== ""))
      .map((row) => this.toRecord(row));
  }

  async findById(id: string): Promise<T | undefined> {
    const located = await this.locate(id);
    return located?.record;
  }

  async locate(id: string): Promise<LocatedRecord<T> | undefined> {
    const rows = await this.loadRows(true);
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
      if ((rows[rowIndex]?.[this.idIndex] ?? "") === id) {
        return {
          record: this.toRecord(rows[rowIndex] ?? []),
          rowIndex,
          rowNumber: rowIndex + 1,
        };
      }
    }
    return undefined;
  }

  async append(record: T): Promise<T> {
    await this.api.append(this.name, [
      recordToRow(this.headers, record as unknown as Record<string, unknown>),
    ]);
    this.invalidate();
    return record;
  }

  async appendMany(records: T[]): Promise<T[]> {
    if (records.length === 0) return [];
    await this.api.append(
      this.name,
      records.map((record) =>
        recordToRow(this.headers, record as unknown as Record<string, unknown>),
      ),
    );
    this.invalidate();
    return records;
  }

  async updateById(
    id: string,
    patch: Partial<T>,
    options: { expectedVersion?: number } = {},
  ): Promise<T> {
    const rows = await this.loadRows(false);
    const rowIndex = rows.findIndex((row, index) => index > 0 && (row[this.idIndex] ?? "") === id);

    if (rowIndex === -1) {
      throw new NotFoundError(`Record not found in ${this.name}`, { id });
    }

    const current = this.toRecord(rows[rowIndex] ?? []);
    const currentVersion = this.hasVersion
      ? parseNumber(rows[rowIndex]?.[this.versionIndex])
      : undefined;

    if (
      options.expectedVersion !== undefined &&
      this.hasVersion &&
      currentVersion !== options.expectedVersion
    ) {
      throw new ConflictError(`The record in ${this.name} was changed by someone else`, {
        expectedVersion: options.expectedVersion,
        actualVersion: currentVersion,
      });
    }

    const nextVersion = this.hasVersion ? (currentVersion ?? 0) + 1 : undefined;
    const merged: Record<string, unknown> = {
      ...current,
      ...patch,
      [this.idColumn]: id,
      ...(nextVersion !== undefined ? { version: String(nextVersion) } : {}),
    };

    const sheetRowNumber = rowIndex + 1;
    const lastColumn = columnLetter(this.headers.length);
    const range = `${quoteSheetName(this.name)}!A${sheetRowNumber}:${lastColumn}${sheetRowNumber}`;

    await this.api.update(range, [recordToRow(this.headers, merged)]);
    this.invalidate();

    return merged as unknown as T;
  }

  async count(): Promise<number> {
    const records = await this.list();
    return records.length;
  }
}

export function createSheetTable<T extends object>(
  api: SheetsApi,
  name: WorksheetName,
  options?: SheetTableOptions,
): SheetTable<T> {
  return new SheetTable<T>(api, name, options);
}

export type { SheetRecord };
