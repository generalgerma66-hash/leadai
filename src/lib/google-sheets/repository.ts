import "server-only";

import type { WorksheetName } from "@/lib/sheets/schema";
import type { SheetsApi } from "@/lib/sheets/client";
import { createSheetTable, type SheetTable, type SheetTableOptions } from "@/lib/sheets/table";

/**
 * Typed repository layer over the Google Sheets engine.
 *
 * Repositories expose an entity-shaped API (`list`, `findById`, `filter`,
 * `page`, `create`, `update`, duplicate detection) and hide the row/cell
 * mechanics. They are deliberately thin so the same interfaces can later be
 * backed by PostgreSQL without touching callers.
 *
 * Sheets has no transactions, unique constraints or joins: `create`/`update`
 * are single-request operations and duplicate checks are best-effort.
 */

export type Predicate<T> = (record: T) => boolean;

export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface RepositoryDefinition {
  worksheet: WorksheetName;
  /** Primary-key column, e.g. `lead_id`. */
  idColumn: string;
  options?: SheetTableOptions;
}

const MAX_PAGE_SIZE = 100;

export class SheetRepository<T extends object> {
  constructor(private readonly table: SheetTable<T>) {}

  get worksheet(): WorksheetName {
    return this.table.worksheetName;
  }

  async list(): Promise<T[]> {
    return this.table.list();
  }

  async findById(id: string): Promise<T | undefined> {
    return this.table.findById(id);
  }

  async findOne(predicate: Predicate<T>): Promise<T | undefined> {
    return (await this.table.list()).find(predicate);
  }

  async filter(predicate: Predicate<T>): Promise<T[]> {
    return (await this.table.list()).filter(predicate);
  }

  async exists(predicate: Predicate<T>): Promise<boolean> {
    return (await this.table.list()).some(predicate);
  }

  /** Best-effort duplicate detection before an append. */
  async findDuplicate(predicate: Predicate<T>): Promise<T | undefined> {
    return this.findOne(predicate);
  }

  async count(): Promise<number> {
    return (await this.table.list()).length;
  }

  async page(requestedPage = 1, requestedPageSize = 25): Promise<PageResult<T>> {
    const page = Math.max(1, Math.trunc(requestedPage) || 1);
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(requestedPageSize) || 25));
    const all = await this.table.list();
    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    return {
      items: all.slice(start, start + pageSize),
      page,
      pageSize,
      total,
      totalPages,
    };
  }

  async create(record: T): Promise<T> {
    return this.table.append(record);
  }

  async createMany(records: T[]): Promise<T[]> {
    return this.table.appendMany(records);
  }

  async update(
    id: string,
    patch: Partial<T>,
    options: { expectedVersion?: number } = {},
  ): Promise<T> {
    return this.table.updateById(id, patch, options);
  }
}

export function createRepository<T extends object>(
  api: SheetsApi,
  definition: RepositoryDefinition,
): SheetRepository<T> {
  const table = createSheetTable<T>(api, definition.worksheet, {
    ...definition.options,
    idColumn: definition.idColumn,
  });
  return new SheetRepository<T>(table);
}
