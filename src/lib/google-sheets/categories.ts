import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Categories` worksheet repository. */

export interface CategoryRow {
  category_id: string;
  category_name: string;
  slug?: string;
  category_type?: string;
  description?: string;
  image_media_id?: string;
  parent_id?: string;
  sort_order?: number | string;
  status?: string;
  seo_title?: string;
  seo_description?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const CATEGORIES_SHEET = "Categories" as const;
export const CATEGORIES_ID_COLUMN = "category_id" as const;

export function createCategoriesRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<CategoryRow> {
  return createRepository<CategoryRow>(api, {
    worksheet: CATEGORIES_SHEET,
    idColumn: CATEGORIES_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findCategoryBySlug(
  repository: SheetRepository<CategoryRow>,
  slug: string,
): Promise<CategoryRow | undefined> {
  return repository.findOne((category) => category.slug === slug);
}
