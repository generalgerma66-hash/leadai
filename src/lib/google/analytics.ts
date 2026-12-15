import "server-only";

import { z } from "zod";

import { ConfigurationError, RateLimitError, UpstreamError, ValidationError } from "@/lib/errors";

import { GOOGLE_SCOPES, getGoogleAccessToken } from "./auth";

/**
 * Google Analytics 4 Data API (v1beta) read-only client.
 *
 * GA4 sessions are website-session measurements. They are not Search Console
 * clicks/impressions and must be labelled separately in reporting.
 */

export const GA4_API_BASE = "https://analyticsdata.googleapis.com/v1beta";
export const GA4_MAX_DATE_RANGE_DAYS = 366;

export const GA4_DIMENSIONS = [
  "date",
  "sessionDefaultChannelGroup",
  "sessionSource",
  "sessionMedium",
  "sessionCampaign",
  "landingPage",
] as const;
export type Ga4Dimension = (typeof GA4_DIMENSIONS)[number];

export const GA4_METRICS = ["sessions", "totalUsers", "screenPageViews"] as const;
export type Ga4Metric = (typeof GA4_METRICS)[number];

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must be YYYY-MM-DD")
  .refine((value) => {
    const time = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  }, "Invalid calendar date");

export const ga4FilterSchema = z.object({
  dimension: z.enum(GA4_DIMENSIONS),
  value: z.string().trim().min(1).max(200),
});

export const ga4QuerySchema = z.object({
  startDate: isoDate,
  endDate: isoDate,
  dimensions: z.array(z.enum(GA4_DIMENSIONS)).min(1).max(3).default(["sessionDefaultChannelGroup"]),
  metrics: z.array(z.enum(GA4_METRICS)).min(1).max(3).default(["sessions"]),
  filters: z.array(ga4FilterSchema).max(5).optional(),
  limit: z.coerce.number().int().min(1).max(10_000).default(1000),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export type Ga4QueryInput = z.input<typeof ga4QuerySchema>;
export type Ga4Query = z.infer<typeof ga4QuerySchema>;

export interface Ga4Row {
  dimensions: string[];
  metrics: number[];
}

export interface Ga4ReportResult {
  dimensionNames: string[];
  metricNames: string[];
  rows: Ga4Row[];
  rowCount: number;
}

export interface Ga4Client {
  runReport(propertyId: string, query: Ga4Query): Promise<Ga4ReportResult>;
}

export function normalizeGa4PropertyId(value: string): string {
  const trimmed = value.trim();
  const numeric = trimmed.replace(/^properties\//i, "");
  if (!/^\d+$/.test(numeric)) {
    throw new ValidationError("GA4_PROPERTY_ID must be a numeric property ID");
  }
  return numeric;
}

function toUtcDay(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

export function validateGa4Query(input: Ga4QueryInput): Ga4Query {
  const parsed = ga4QuerySchema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.issues[0]?.message ?? "Invalid GA4 query");
  }
  const query = parsed.data;
  const start = toUtcDay(query.startDate);
  const end = toUtcDay(query.endDate);
  if (start > end) throw new ValidationError("The start date must be on or before the end date");
  if (Math.round((end - start) / (24 * 60 * 60 * 1000)) + 1 > GA4_MAX_DATE_RANGE_DAYS) {
    throw new ValidationError(`GA4 analytics requests are limited to ${GA4_MAX_DATE_RANGE_DAYS} days`);
  }
  return query;
}

export function buildGa4RequestBody(query: Ga4Query): Record<string, unknown> {
  const filters = query.filters ?? [];
  const dimensionFilter =
    filters.length === 0
      ? undefined
      : filters.length === 1
        ? {
            filter: {
              fieldName: filters[0]!.dimension,
              stringFilter: { matchType: "EXACT", value: filters[0]!.value },
            },
          }
        : {
            andGroup: {
              expressions: filters.map((filter) => ({
                filter: {
                  fieldName: filter.dimension,
                  stringFilter: { matchType: "EXACT", value: filter.value },
                },
              })),
            },
          };

  return {
    dateRanges: [{ startDate: query.startDate, endDate: query.endDate }],
    dimensions: query.dimensions.map((name) => ({ name })),
    metrics: query.metrics.map((name) => ({ name })),
    ...(dimensionFilter ? { dimensionFilter } : {}),
    limit: query.limit,
    offset: query.offset,
    keepEmptyRows: false,
  };
}

const ga4ResponseSchema = z.object({
  dimensionHeaders: z.array(z.object({ name: z.string() })).default([]),
  metricHeaders: z.array(z.object({ name: z.string() })).default([]),
  rows: z
    .array(
      z.object({
        dimensionValues: z.array(z.object({ value: z.string().optional().default("") })).default([]),
        metricValues: z.array(z.object({ value: z.string().optional().default("0") })).default([]),
      }),
    )
    .default([]),
  rowCount: z.coerce.number().default(0),
});

export interface CreateGa4ClientOptions {
  fetch?: typeof fetch;
  getAccessToken?: () => Promise<string>;
}

export function createGa4Client(options: CreateGa4ClientOptions = {}): Ga4Client {
  const fetcher = options.fetch ?? fetch;
  const getToken = options.getAccessToken ?? (() => getGoogleAccessToken(GOOGLE_SCOPES.analytics));

  return {
    async runReport(propertyId, query) {
      const normalizedProperty = normalizeGa4PropertyId(propertyId);
      const token = await getToken();
      let response: Response;
      try {
        response = await fetcher(`${GA4_API_BASE}/properties/${normalizedProperty}:runReport`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(buildGa4RequestBody(query)),
        });
      } catch {
        throw new UpstreamError("The GA4 request failed");
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new ConfigurationError(
            "GA4 access was denied. Grant the service account Viewer access to the GA4 property.",
          );
        }
        if (response.status === 429) {
          throw new RateLimitError("The GA4 API rate limit was reached. Try again later.");
        }
        if (response.status === 400) {
          throw new ValidationError("GA4 rejected the analytics query");
        }
        throw new UpstreamError(`The GA4 API returned HTTP ${response.status}`);
      }

      const payload = ga4ResponseSchema.safeParse(await response.json());
      if (!payload.success) {
        throw new UpstreamError("GA4 returned an unexpected response shape");
      }
      return {
        dimensionNames: payload.data.dimensionHeaders.map((header) => header.name),
        metricNames: payload.data.metricHeaders.map((header) => header.name),
        rows: payload.data.rows.map((row) => ({
          dimensions: row.dimensionValues.map((value) => value.value),
          metrics: row.metricValues.map((value) => Number(value.value) || 0),
        })),
        rowCount: payload.data.rowCount,
      };
    },
  };
}

let defaultClient: Ga4Client | null = null;

export function getGa4Client(): Ga4Client {
  if (!defaultClient) defaultClient = createGa4Client();
  return defaultClient;
}

export function resetDefaultGa4ClientForTests(): void {
  defaultClient = null;
}
