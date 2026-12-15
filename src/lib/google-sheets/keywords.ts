import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `SEO_Keywords` worksheet repository. */

export interface KeywordRow {
  keyword_id: string;
  keyword: string;
  normalized_keyword: string;
  location?: string;
  state?: string;
  intent?: string;
  topic?: string;
  priority?: number | string;
  target_url?: string;
  language?: string;
  monthly_volume?: number | string;
  volume_source?: string;
  difficulty?: number | string;
  difficulty_source?: string;
  impressions?: number | string;
  clicks?: number | string;
  ctr?: number | string;
  average_position?: number | string;
  last_updated?: string;
  current_position?: number | string;
  position_updated_at?: string;
  status?: string;
  notes?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const SEO_KEYWORDS_SHEET = "SEO_Keywords" as const;
export const SEO_KEYWORDS_ID_COLUMN = "keyword_id" as const;

export function createKeywordsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<KeywordRow> {
  return createRepository<KeywordRow>(api, {
    worksheet: SEO_KEYWORDS_SHEET,
    idColumn: SEO_KEYWORDS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function normalizeKeyword(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
