import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Pages` worksheet repository. */

export interface PageRow {
  id: string;
  path?: string;
  title?: string;
  excerpt?: string;
  content_markdown?: string;
  status?: string;
  reviewer_id?: string;
  reviewed_at?: string;
  seo_title?: string;
  seo_description?: string;
  og_media_id?: string;
  canonical_path?: string;
  noindex?: string;
  published_at?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const PAGES_SHEET = "Pages" as const;
export const PAGES_ID_COLUMN = "id" as const;

export function createPagesRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<PageRow> {
  return createRepository<PageRow>(api, {
    worksheet: PAGES_SHEET,
    idColumn: PAGES_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findPageByPath(
  repository: SheetRepository<PageRow>,
  path: string,
): Promise<PageRow | undefined> {
  return repository.findOne((page) => page.path === path);
}
