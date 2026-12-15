import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Brands` worksheet repository. */

export interface BrandRow {
  brand_id: string;
  brand_name: string;
  slug?: string;
  description?: string;
  website_url?: string;
  logo_key?: string;
  logo_media_id?: string;
  status?: string;
  seo_title?: string;
  seo_description?: string;
  sort_order?: number | string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const BRANDS_SHEET = "Brands" as const;
export const BRANDS_ID_COLUMN = "brand_id" as const;

export function createBrandsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<BrandRow> {
  return createRepository<BrandRow>(api, {
    worksheet: BRANDS_SHEET,
    idColumn: BRANDS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findBrandBySlug(
  repository: SheetRepository<BrandRow>,
  slug: string,
): Promise<BrandRow | undefined> {
  return repository.findOne((brand) => brand.slug === slug);
}
