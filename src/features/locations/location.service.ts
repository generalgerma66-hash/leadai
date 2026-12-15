import "server-only";

import { assertPermission, type Principal } from "@/lib/auth/guards";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { createLocationsRepository, type LocationRow } from "@/lib/google-sheets/locations";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { createId } from "@/lib/utils/id";

import {
  LOCATION_STATUS_LABELS,
  locationContentWordCount,
  locationCreateSchema,
  locationUpdateSchema,
  type LocationStatus,
} from "./location.schema";

/**
 * Location SEO service and publish gate.
 *
 * Location pages are only published for serviceable areas with substantive,
 * unique content and a recorded reviewer sign-off. Unverified or thin pages are
 * kept as noindex drafts rather than being exposed as doorway pages.
 */

export interface LocationServiceDeps {
  locations?: SheetRepository<LocationRow>;
  now?: () => number;
}

export interface LocationView {
  id: string;
  state: string;
  stateSlug: string;
  city: string;
  citySlug: string;
  slug: string;
  serviceArea?: string;
  serviceAvailable: boolean;
  pageTitle: string;
  h1: string;
  description: string;
  contentMarkdown: string;
  isPhysicalClinic: boolean;
  clinicName?: string;
  clinicAddress?: string;
  clinicPhone?: string;
  clinicMapUrl?: string;
  status: LocationStatus;
  statusLabel: string;
  seoTitle?: string;
  seoDescription?: string;
  reviewerId?: string;
  reviewedAt?: string;
  publishedAt?: string;
  wordCount: number;
  updatedAt: string;
}

export interface LocationFilters {
  status?: string;
  q?: string;
  state?: string;
}

export interface LocationPublishGate {
  canPublish: boolean;
  reasons: string[];
}

function repository(deps: LocationServiceDeps): SheetRepository<LocationRow> {
  return deps.locations ?? createLocationsRepository();
}

function parseBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  return ["true", "1", "yes", "y", "on"].includes(String(value ?? "").trim().toLowerCase());
}

export function toLocationView(row: LocationRow): LocationView {
  const status = (row.status ?? row.page_status ?? "draft") as LocationStatus;
  return {
    id: row.location_id,
    state: row.state ?? "",
    stateSlug: row.state_slug ?? "",
    city: row.city ?? "",
    citySlug: row.city_slug ?? "",
    slug: row.slug ?? `${row.state_slug ?? ""}/${row.city_slug ?? ""}`,
    serviceArea: row.service_area || undefined,
    serviceAvailable: parseBoolean(row.service_available),
    pageTitle: row.page_title || row.h1 || `${row.city ?? ""}`,
    h1: row.h1 || row.page_title || `${row.city ?? ""}`,
    description: row.description || row.seo_description || "",
    contentMarkdown: row.content_markdown ?? "",
    isPhysicalClinic: parseBoolean(row.is_physical_clinic),
    clinicName: row.clinic_name || undefined,
    clinicAddress: row.clinic_address || undefined,
    clinicPhone: row.clinic_phone || undefined,
    clinicMapUrl: row.clinic_map_url || undefined,
    status,
    statusLabel: LOCATION_STATUS_LABELS[status] ?? status,
    seoTitle: row.seo_title || undefined,
    seoDescription: row.seo_description || undefined,
    reviewerId: row.content_reviewed_by || undefined,
    reviewedAt: row.content_reviewed_at || undefined,
    publishedAt: row.published_at || undefined,
    wordCount: locationContentWordCount(row.content_markdown),
    updatedAt: row.updated_at,
  };
}

export function evaluateLocationPublishGate(location: LocationView): LocationPublishGate {
  const reasons: string[] = [];
  if (location.status !== "approved") {
    reasons.push("The location must be approved by a reviewer before publishing");
  }
  if (!location.serviceAvailable) {
    reasons.push("Confirm the area is genuinely serviceable before publishing");
  }
  if (location.wordCount < 80) {
    reasons.push("Add unique, substantive content (at least 80 words) before publishing");
  }
  if (!location.description || location.description.length < 20) {
    reasons.push("Add a description of the service available in this area");
  }
  if (!location.reviewedAt) {
    reasons.push("A reviewer must sign off before this page is published");
  }
  if (!location.seoTitle || !location.seoDescription) {
    reasons.push("Add an SEO title and description before publishing");
  }
  if (location.isPhysicalClinic && (!location.clinicAddress || !location.clinicPhone)) {
    reasons.push("A physical clinic page needs a verified address and phone number");
  }
  return { canPublish: reasons.length === 0, reasons };
}

async function assertAreaUnique(
  locations: SheetRepository<LocationRow>,
  stateSlug: string,
  citySlug: string,
  exceptId?: string,
): Promise<void> {
  const duplicate = await locations.findOne(
    (row) =>
      row.state_slug === stateSlug &&
      row.city_slug === citySlug &&
      row.location_id !== exceptId &&
      !row.archived_at,
  );
  if (duplicate) throw new ConflictError("A page already exists for that state and city");
}

export async function listLocationsForAdmin(
  principal: Principal,
  filters: LocationFilters = {},
  deps: LocationServiceDeps = {},
): Promise<LocationView[]> {
  assertPermission(principal, "locations:read");
  const query = filters.q?.trim().toLowerCase();
  const rows = await repository(deps).list();
  return rows
    .filter((row) => !row.archived_at || filters.status === "archived")
    .filter((row) => (filters.status ? (row.status ?? "draft") === filters.status : true))
    .filter((row) =>
      filters.state ? (row.state_slug ?? "").toLowerCase() === filters.state.toLowerCase() : true,
    )
    .filter((row) =>
      query
        ? `${row.state ?? ""} ${row.city ?? ""} ${row.page_title ?? ""}`.toLowerCase().includes(query)
        : true,
    )
    .map(toLocationView)
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

export async function getLocationForAdmin(
  principal: Principal,
  locationId: string,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "locations:read");
  const row = await repository(deps).findById(locationId);
  if (!row) throw new NotFoundError("Location not found");
  return toLocationView(row);
}

export async function createLocation(
  principal: Principal,
  rawInput: unknown,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "locations:write");
  const input = locationCreateSchema.parse(rawInput);
  const locations = repository(deps);
  await assertAreaUnique(locations, input.stateSlug, input.citySlug);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();

  const row: LocationRow = {
    location_id: createId("LOC"),
    state: input.state,
    state_slug: input.stateSlug,
    city: input.city,
    city_slug: input.citySlug,
    slug: input.slug,
    service_area: input.serviceArea,
    service_available: input.serviceAvailable ? "TRUE" : "FALSE",
    page_title: input.pageTitle,
    h1: input.h1,
    description: input.description,
    content_markdown: input.contentMarkdown,
    clinic_name: input.clinicName,
    clinic_address: input.clinicAddress,
    clinic_phone: input.clinicPhone,
    clinic_map_url: input.clinicMapUrl,
    is_physical_clinic: input.isPhysicalClinic ? "TRUE" : "FALSE",
    page_status: "draft",
    status: "draft",
    seo_title: input.seoTitle,
    seo_description: input.seoDescription,
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };
  return toLocationView(await locations.create(row));
}

export async function updateLocation(
  principal: Principal,
  locationId: string,
  rawInput: unknown,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "locations:write");
  const input = locationUpdateSchema.parse(rawInput);
  const locations = repository(deps);
  const existing = await locations.findById(locationId);
  if (!existing || existing.archived_at) throw new NotFoundError("Location not found");

  const patch: Partial<LocationRow> = {
    updated_at: new Date(deps.now?.() ?? Date.now()).toISOString(),
    updated_by: principal.id,
  };
  if (input.state !== undefined) patch.state = input.state;
  if (input.city !== undefined) patch.city = input.city;
  if (input.state !== undefined || input.city !== undefined) {
    const stateSlug = input.state ? slugFor(input.state) : existing.state_slug ?? "";
    const citySlug = input.city ? slugFor(input.city) : existing.city_slug ?? "";
    await assertAreaUnique(locations, stateSlug, citySlug, locationId);
    patch.state_slug = stateSlug;
    patch.city_slug = citySlug;
    patch.slug = `${stateSlug}/${citySlug}`;
  }
  if (input.serviceArea !== undefined) patch.service_area = input.serviceArea;
  if (input.serviceAvailable !== undefined) patch.service_available = input.serviceAvailable ? "TRUE" : "FALSE";
  if (input.pageTitle !== undefined) patch.page_title = input.pageTitle;
  if (input.h1 !== undefined) patch.h1 = input.h1;
  if (input.description !== undefined) patch.description = input.description;
  if (input.contentMarkdown !== undefined) patch.content_markdown = input.contentMarkdown;
  if (input.clinicName !== undefined) patch.clinic_name = input.clinicName;
  if (input.clinicAddress !== undefined) patch.clinic_address = input.clinicAddress;
  if (input.clinicPhone !== undefined) patch.clinic_phone = input.clinicPhone;
  if (input.clinicMapUrl !== undefined) patch.clinic_map_url = input.clinicMapUrl;
  if (input.isPhysicalClinic !== undefined) patch.is_physical_clinic = input.isPhysicalClinic ? "TRUE" : "FALSE";
  if (input.seoTitle !== undefined) patch.seo_title = input.seoTitle;
  if (input.seoDescription !== undefined) patch.seo_description = input.seoDescription;

  return toLocationView(await locations.update(locationId, patch));
}

function slugFor(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function submitLocationForReview(
  principal: Principal,
  locationId: string,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "locations:write");
  const locations = repository(deps);
  const existing = await locations.findById(locationId);
  if (!existing || existing.archived_at) throw new NotFoundError("Location not found");
  if ((existing.status ?? "draft") !== "draft") {
    throw new ValidationError("Only drafts can be submitted for review");
  }
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toLocationView(
    await locations.update(locationId, {
      status: "in_review",
      page_status: "in_review",
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export async function approveLocation(
  principal: Principal,
  locationId: string,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "content:review");
  const locations = repository(deps);
  const existing = await locations.findById(locationId);
  if (!existing || existing.archived_at) throw new NotFoundError("Location not found");
  const status = existing.status ?? "draft";
  if (status !== "in_review" && status !== "draft") {
    throw new ValidationError("Only drafts or in-review pages can be approved");
  }
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toLocationView(
    await locations.update(locationId, {
      status: "approved",
      page_status: "approved",
      content_reviewed_by: principal.id,
      content_reviewed_at: nowIso,
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export async function publishLocation(
  principal: Principal,
  locationId: string,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "locations:publish");
  const locations = repository(deps);
  const existing = await locations.findById(locationId);
  if (!existing || existing.archived_at) throw new NotFoundError("Location not found");
  const view = toLocationView(existing);
  if (view.status === "published") throw new ValidationError("This location is already published");
  const gate = evaluateLocationPublishGate(view);
  if (!gate.canPublish) throw new ValidationError(gate.reasons[0] ?? "This page is not ready to publish");

  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toLocationView(
    await locations.update(locationId, {
      status: "published",
      page_status: "published",
      published_at: nowIso,
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export async function unpublishLocation(
  principal: Principal,
  locationId: string,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "locations:publish");
  const locations = repository(deps);
  const existing = await locations.findById(locationId);
  if (!existing || existing.archived_at) throw new NotFoundError("Location not found");
  if ((existing.status ?? "draft") !== "published") {
    throw new ValidationError("Only published pages can be unpublished");
  }
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toLocationView(
    await locations.update(locationId, {
      status: "draft",
      page_status: "draft",
      published_at: undefined,
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export async function archiveLocation(
  principal: Principal,
  locationId: string,
  deps: LocationServiceDeps = {},
): Promise<LocationView> {
  assertPermission(principal, "locations:write");
  const locations = repository(deps);
  const existing = await locations.findById(locationId);
  if (!existing) throw new NotFoundError("Location not found");
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toLocationView(
    await locations.update(locationId, {
      status: "archived",
      page_status: "archived",
      archived_at: nowIso,
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export function isPubliclyIndexableLocation(location: LocationView): boolean {
  return (
    location.status === "published" &&
    location.serviceAvailable &&
    location.reviewedAt !== undefined &&
    location.wordCount >= 80
  );
}

async function getPublishedLocationCached(
  stateSlug: string,
  citySlug: string,
): Promise<LocationView | undefined> {
  "use cache";
  const row = await repository({}).findOne(
    (item) => item.state_slug === stateSlug && item.city_slug === citySlug,
  );
  if (!row) return undefined;
  const view = toLocationView(row);
  return isPubliclyIndexableLocation(view) ? view : undefined;
}

/** Public read: returns only published, reviewed, serviceable location pages. */
export async function getPublishedLocation(
  stateSlug: string,
  citySlug: string,
  deps?: LocationServiceDeps,
): Promise<LocationView | undefined> {
  if (!deps) {
    return getPublishedLocationCached(stateSlug, citySlug);
  }
  const row = await repository(deps).findOne(
    (item) => item.state_slug === stateSlug && item.city_slug === citySlug,
  );
  if (!row) return undefined;
  const view = toLocationView(row);
  return isPubliclyIndexableLocation(view) ? view : undefined;
}

async function listPublishedLocationsCached(): Promise<LocationView[]> {
  "use cache";
  try {
    const rows = await repository({}).list();
    return rows.map(toLocationView).filter(isPubliclyIndexableLocation);
  } catch {
    return [];
  }
}

export async function listPublishedLocations(
  deps?: LocationServiceDeps,
): Promise<LocationView[]> {
  if (!deps) {
    return listPublishedLocationsCached();
  }
  try {
    const rows = await repository(deps).list();
    return rows.map(toLocationView).filter(isPubliclyIndexableLocation);
  } catch {
    return [];
  }
}
