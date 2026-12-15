import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Redirects` worksheet repository. */

export interface RedirectRow {
  id: string;
  from_path: string;
  to_path: string;
  status_code?: number | string;
  redirect_type?: string;
  is_active?: string;
  hit_count?: number | string;
  notes?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const REDIRECTS_SHEET = "Redirects" as const;
export const REDIRECTS_ID_COLUMN = "id" as const;

export function createRedirectsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<RedirectRow> {
  return createRepository<RedirectRow>(api, {
    worksheet: REDIRECTS_SHEET,
    idColumn: REDIRECTS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}
