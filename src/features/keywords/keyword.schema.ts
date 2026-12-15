import { z } from "zod";

import { normalizeKeyword } from "@/lib/google-sheets/keywords";

export const KEYWORD_INTENTS = [
  "informational",
  "commercial",
  "transactional",
  "local",
  "navigational",
] as const;
export type KeywordIntent = (typeof KEYWORD_INTENTS)[number];

export const KEYWORD_STATUSES = [
  "idea",
  "approved",
  "in_progress",
  "published",
  "monitoring",
  "archived",
] as const;
export type KeywordStatus = (typeof KEYWORD_STATUSES)[number];

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

const optionalCount = (label: string) =>
  z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => {
      if (value === undefined || value === "") return undefined;
      return Number(value);
    })
    .refine((value) => value === undefined || (Number.isFinite(value) && value >= 0), {
      message: `${label} must be zero or greater`,
    });

const targetUrl = z
  .string()
  .trim()
  .max(300)
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine(
    (value) => value === undefined || value.startsWith("/") || /^https?:\/\//i.test(value),
    { message: "Target URL must be a site path (starting with /) or an absolute URL" },
  );

const baseFields = {
  keyword: z.string().trim().min(2, "Keyword is required").max(200),
  intent: z.enum(KEYWORD_INTENTS).default("informational"),
  location: optionalText(120),
  state: optionalText(120),
  topic: optionalText(120),
  priority: z.coerce.number().int().min(1).max(5).default(3),
  target_url: targetUrl,
  language: z.string().trim().min(2).max(20).default("en-IN"),
  monthly_volume: optionalCount("Monthly volume"),
  volume_source: optionalText(300),
  difficulty: optionalCount("Difficulty"),
  difficulty_source: optionalText(300),
  status: z.enum(KEYWORD_STATUSES).default("idea"),
  notes: optionalText(1000),
};

function requireSources<
  T extends {
    monthly_volume?: number | undefined;
    volume_source?: string | undefined;
    difficulty?: number | undefined;
    difficulty_source?: string | undefined;
  },
>(value: T, context: z.RefinementCtx): void {
  if (value.monthly_volume !== undefined && !value.volume_source) {
    context.addIssue({
      code: "custom",
      path: ["volume_source"],
      message: "A search volume needs a documented source; do not enter invented volumes",
    });
  }
  if (value.difficulty !== undefined && !value.difficulty_source) {
    context.addIssue({
      code: "custom",
      path: ["difficulty_source"],
      message: "A difficulty score needs a documented source",
    });
  }
}

export const keywordCreateSchema = z
  .object(baseFields)
  .superRefine(requireSources)
  .transform((value) => ({ ...value, normalized_keyword: normalizeKeyword(value.keyword) }));

export type KeywordCreateInput = z.infer<typeof keywordCreateSchema>;

export const keywordUpdateSchema = z
  .object({
    keyword: z.string().trim().min(2).max(200).optional(),
    intent: z.enum(KEYWORD_INTENTS).optional(),
    location: optionalText(120),
    state: optionalText(120),
    topic: optionalText(120),
    priority: z.coerce.number().int().min(1).max(5).optional(),
    target_url: targetUrl,
    language: z.string().trim().min(2).max(20).optional(),
    monthly_volume: optionalCount("Monthly volume"),
    volume_source: optionalText(300),
    difficulty: optionalCount("Difficulty"),
    difficulty_source: optionalText(300),
    status: z.enum(KEYWORD_STATUSES).optional(),
    notes: optionalText(1000),
  })
  .superRefine(requireSources)
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

export type KeywordUpdateInput = z.infer<typeof keywordUpdateSchema>;

export const keywordGscMetricSchema = z.object({
  query: z.string().trim().min(1).max(300),
  impressions: z.number().nonnegative(),
  clicks: z.number().nonnegative(),
  ctrPercent: z.number().nonnegative().max(100).optional(),
  position: z.number().positive().optional(),
});

export type KeywordGscMetric = z.infer<typeof keywordGscMetricSchema>;

export function computeKeywordCtrPercent(clicks: number, impressions: number): number {
  if (!Number.isFinite(clicks) || !Number.isFinite(impressions) || impressions <= 0) return 0;
  return Math.round((clicks / impressions) * 10000) / 100;
}
