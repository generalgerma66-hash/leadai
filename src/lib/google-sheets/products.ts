import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Products` worksheet repository. */

export interface ProductRow {
  product_id: string;
  product_name: string;
  slug: string;
  brand_id?: string;
  category_id?: string;
  model?: string;
  short_description?: string;
  description?: string;
  description_markdown?: string;
  features?: string;
  features_json?: string;
  specifications_json?: string;
  price?: number | string;
  price_min?: number | string;
  price_max?: number | string;
  price_note?: string;
  image_key?: string;
  image_media_ids_json?: string;
  brochure_media_id?: string;
  status?: string;
  is_featured?: string;
  seo_title?: string;
  seo_description?: string;
  content_source_url?: string;
  verified_by?: string;
  verified_at?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  published_at?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const PRODUCTS_SHEET = "Products" as const;
export const PRODUCTS_ID_COLUMN = "product_id" as const;

export function createProductsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<ProductRow> {
  return createRepository<ProductRow>(api, {
    worksheet: PRODUCTS_SHEET,
    idColumn: PRODUCTS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findProductBySlug(
  repository: SheetRepository<ProductRow>,
  slug: string,
): Promise<ProductRow | undefined> {
  return repository.findOne((product) => product.slug === slug);
}
