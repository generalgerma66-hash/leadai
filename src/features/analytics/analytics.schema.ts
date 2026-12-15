import { z } from "zod";

import { ValidationError } from "@/lib/errors";

export const ANALYTICS_RANGE_PRESETS = [
  "today",
  "yesterday",
  "last_7_days",
  "last_30_days",
  "last_90_days",
  "custom",
] as const;
export type AnalyticsRangePreset = (typeof ANALYTICS_RANGE_PRESETS)[number];

export const ANALYTICS_RANGE_LABELS: Record<AnalyticsRangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  last_7_days: "Last 7 days",
  last_30_days: "Last 30 days",
  last_90_days: "Last 90 days",
  custom: "Custom range",
};

export const ANALYTICS_MAX_RANGE_DAYS = 366;

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must be YYYY-MM-DD")
  .refine((value) => {
    const time = Date.parse(`${value}T00:00:00Z`);
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  }, "Invalid calendar date");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

export const analyticsFiltersSchema = z.object({
  range: z.enum(ANALYTICS_RANGE_PRESETS).default("last_30_days"),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  state: optionalText(80),
  city: optionalText(80),
  product: optionalText(300),
  source: optionalText(100),
  salesperson: optionalText(120),
});

export type AnalyticsFiltersInput = z.infer<typeof analyticsFiltersSchema>;
export type AnalyticsFilters = AnalyticsFiltersInput;

export interface ResolvedAnalyticsRange {
  preset: AnalyticsRangePreset;
  startDate: string;
  endDate: string;
  previousStartDate: string;
  previousEndDate: string;
  days: number;
}

const IST_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function istDateKey(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return IST_FORMATTER.format(date);
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const time = Date.parse(`${dateKey}T00:00:00Z`) + days * 24 * 60 * 60 * 1000;
  return new Date(time).toISOString().slice(0, 10);
}

function diffDays(startDate: string, endDate: string): number {
  return Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / (24 * 60 * 60 * 1000)) + 1;
}

export function resolveAnalyticsRange(
  filters: {
    range: AnalyticsRangePreset;
    startDate?: string;
    endDate?: string;
  },
  nowMs = Date.now(),
): ResolvedAnalyticsRange {
  const today = istDateKey(nowMs);
  let startDate: string;
  let endDate: string;

  switch (filters.range) {
    case "today":
      startDate = today;
      endDate = today;
      break;
    case "yesterday":
      startDate = addDaysToDateKey(today, -1);
      endDate = startDate;
      break;
    case "last_7_days":
      endDate = today;
      startDate = addDaysToDateKey(today, -6);
      break;
    case "last_90_days":
      endDate = today;
      startDate = addDaysToDateKey(today, -89);
      break;
    case "custom": {
      if (!filters.startDate || !filters.endDate) {
        throw new ValidationError("Select both a start and end date for a custom range");
      }
      startDate = filters.startDate;
      endDate = filters.endDate;
      break;
    }
    case "last_30_days":
    default:
      endDate = today;
      startDate = addDaysToDateKey(today, -29);
      break;
  }

  if (startDate > endDate) {
    throw new ValidationError("The start date must be on or before the end date");
  }
  if (endDate > today) {
    throw new ValidationError("The end date cannot be in the future");
  }
  const days = diffDays(startDate, endDate);
  if (days > ANALYTICS_MAX_RANGE_DAYS) {
    throw new ValidationError(`Analytics ranges are limited to ${ANALYTICS_MAX_RANGE_DAYS} days`);
  }

  return {
    preset: filters.range,
    startDate,
    endDate,
    previousStartDate: addDaysToDateKey(startDate, -days),
    previousEndDate: addDaysToDateKey(startDate, -1),
    days,
  };
}

export function enumerateDateKeys(startDate: string, endDate: string): string[] {
  const days = diffDays(startDate, endDate);
  return Array.from({ length: Math.max(0, days) }, (_, index) => addDaysToDateKey(startDate, index));
}

export function normalizeAnalyticsFilter(value: string | undefined): string {
  return (value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-IN");
}

export function percentage(numerator: number, denominator: number): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

/** Parses a product filter encoded as id:<productId> or text:<label>. */
export function parseProductFilter(value: string | undefined): { id?: string; text?: string } {
  if (!value) return {};
  if (value.startsWith("id:")) return { id: value.slice(3).trim() || undefined };
  if (value.startsWith("text:")) return { text: normalizeAnalyticsFilter(value.slice(5)) || undefined };
  return { id: value, text: normalizeAnalyticsFilter(value) };
}
