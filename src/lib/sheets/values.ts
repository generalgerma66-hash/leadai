/**
 * Conversions between typed records and raw spreadsheet rows.
 *
 * All writes use `RAW`, so strings are stored literally and are never treated
 * as formulas. Reads use `UNFORMATTED_VALUE`, so numbers and booleans arrive as
 * native values and are stringified here for consistent handling.
 */

export type SheetRow = string[];
export type SheetRecord = Record<string, string>;

export function toCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function rowToRecord(headers: readonly string[], row: readonly unknown[]): SheetRecord {
  const record: SheetRecord = {};
  for (let index = 0; index < headers.length; index += 1) {
    record[headers[index]] = toCell(row[index]);
  }
  return record;
}

export function recordToRow(headers: readonly string[], record: Record<string, unknown>): SheetRow {
  return headers.map((header) => toCell(record[header]));
}

export function parseBoolean(value: string | undefined): boolean {
  if (value === undefined) return false;
  const normalised = value.trim().toLowerCase();
  return normalised === "true" || normalised === "1" || normalised === "yes";
}

export function parseNumber(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseJson<T>(value: string | undefined, fallback: T): T {
  if (value === undefined || value.trim() === "") return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function stringifyJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}
