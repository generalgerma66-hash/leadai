import "server-only";

import { getServerEnv } from "@/config/env";
import { getSheetsAccessToken } from "@/lib/google/auth";
import { logger } from "@/lib/logging";

import { HttpStatusError, withRetry } from "./retry";

/**
 * Minimal Google Sheets REST client (API v4).
 *
 * We call the REST endpoints directly with `fetch` instead of pulling in the
 * full `googleapis` package. Reads use `UNFORMATTED_VALUE`; writes use `RAW` to
 * avoid formula interpretation of user input.
 */

export interface SheetsApi {
  getValues(range: string): Promise<string[][]>;
  batchGet(ranges: string[]): Promise<string[][][]>;
  append(range: string, values: string[][]): Promise<void>;
  update(range: string, values: string[][]): Promise<void>;
  batchUpdate(data: { range: string; values: string[][] }[]): Promise<void>;
  clear(range: string): Promise<void>;
  getSheetTitles(): Promise<string[]>;
  addSheet(title: string): Promise<void>;
}

interface ValueRangeResponse {
  values?: unknown[][];
}

interface BatchGetResponse {
  valueRanges?: ValueRangeResponse[];
}

interface SpreadsheetMetaResponse {
  sheets?: { properties?: { title?: string } }[];
}

function toStringMatrix(rows: unknown[][] | undefined): string[][] {
  if (!rows) return [];
  return rows.map((row) => row.map((cell) => (cell === null || cell === undefined ? "" : String(cell))));
}

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds * 1000));
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return undefined;
}

export class GoogleSheetsClient implements SheetsApi {
  constructor(private readonly spreadsheetId: string) {}

  private baseUrl(): string {
    return `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(this.spreadsheetId)}`;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    return withRetry(
      async () => {
        const token = await getSheetsAccessToken();

        let response: Response;
        try {
          response = await fetch(`${this.baseUrl()}${path}`, {
            ...init,
            cache: "no-store",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
              ...(init.headers ?? {}),
            },
          });
        } catch {
          throw new HttpStatusError(0, "Network error contacting Google Sheets", 0);
        }

        if (!response.ok) {
          const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
          let detail = "";
          try {
            detail = (await response.text()).slice(0, 500);
          } catch {
            detail = "";
          }
          throw new HttpStatusError(
            response.status,
            `Google Sheets request failed (${response.status})${detail ? `: ${detail}` : ""}`,
            retryAfterMs,
          );
        }

        if (response.status === 204) {
          return undefined as T;
        }

        return (await response.json()) as T;
      },
      {
        onRetry: ({ attempt, delayMs, error }) => {
          logger.warn("Retrying Google Sheets request", {
            attempt,
            delayMs,
            status: error instanceof HttpStatusError ? error.status : undefined,
          });
        },
      },
    );
  }

  async getValues(range: string): Promise<string[][]> {
    const result = await this.request<ValueRangeResponse>(
      `/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS`,
    );
    return toStringMatrix(result.values);
  }

  async batchGet(ranges: string[]): Promise<string[][][]> {
    if (ranges.length === 0) return [];
    const query = ranges
      .map((range) => `ranges=${encodeURIComponent(range)}`)
      .join("&");
    const result = await this.request<BatchGetResponse>(
      `/values:batchGet?${query}&valueRenderOption=UNFORMATTED_VALUE&majorDimension=ROWS`,
    );
    return (result.valueRanges ?? []).map((valueRange) => toStringMatrix(valueRange.values));
  }

  async append(range: string, values: string[][]): Promise<void> {
    if (values.length === 0) return;
    await this.request(
      `/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: "POST", body: JSON.stringify({ values }) },
    );
  }

  async update(range: string, values: string[][]): Promise<void> {
    if (values.length === 0) return;
    await this.request(
      `/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
      { method: "PUT", body: JSON.stringify({ values }) },
    );
  }

  async batchUpdate(data: { range: string; values: string[][] }[]): Promise<void> {
    if (data.length === 0) return;
    await this.request(`/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: data.map((entry) => ({ range: entry.range, values: entry.values })),
      }),
    });
  }

  async clear(range: string): Promise<void> {
    await this.request(`/values/${encodeURIComponent(range)}:clear`, { method: "POST" });
  }

  async getSheetTitles(): Promise<string[]> {
    const result = await this.request<SpreadsheetMetaResponse>(
      `?fields=sheets.properties.title`,
    );
    return (result.sheets ?? [])
      .map((sheet) => sheet.properties?.title ?? "")
      .filter((title) => title.length > 0);
  }

  async addSheet(title: string): Promise<void> {
    await this.request(`:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
    });
  }
}

let singleton: SheetsApi | null = null;

export function getSheetsClient(): SheetsApi {
  if (!singleton) {
    const env = getServerEnv();
    singleton = new GoogleSheetsClient(env.SHEETS_SPREADSHEET_ID);
  }
  return singleton;
}
