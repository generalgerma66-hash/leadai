import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Locations` worksheet repository. */

export interface LocationRow {
  location_id: string;
  state?: string;
  state_slug?: string;
  city?: string;
  city_slug?: string;
  slug?: string;
  service_area?: string;
  service_available?: string;
  page_title?: string;
  h1?: string;
  description?: string;
  content_markdown?: string;
  clinic_name?: string;
  clinic_address?: string;
  clinic_phone?: string;
  clinic_map_url?: string;
  is_physical_clinic?: string;
  page_status?: string;
  status?: string;
  seo_title?: string;
  seo_description?: string;
  content_reviewed_by?: string;
  content_reviewed_at?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
  published_at?: string;
}

export const LOCATIONS_SHEET = "Locations" as const;
export const LOCATIONS_ID_COLUMN = "location_id" as const;

export function createLocationsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<LocationRow> {
  return createRepository<LocationRow>(api, {
    worksheet: LOCATIONS_SHEET,
    idColumn: LOCATIONS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findLocationByStateAndCity(
  repository: SheetRepository<LocationRow>,
  state: string,
  city: string,
): Promise<LocationRow | undefined> {
  return repository.findOne(
    (location) => location.state_slug === state && location.city_slug === city,
  );
}
