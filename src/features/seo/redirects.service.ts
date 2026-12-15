import "server-only";

import { assertPermission, type Principal } from "@/lib/auth/guards";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { createRedirectsRepository, type RedirectRow } from "@/lib/google-sheets/redirects";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { createId } from "@/lib/utils/id";

import {
  isReservedRedirectPath,
  normalizePath,
  redirectCreateSchema,
  redirectUpdateSchema,
} from "./redirect.schema";

/**
 * Redirect inventory used by technical SEO.
 *
 * Redirects are stored in the `Redirects` worksheet and resolved by the public
 * catch-all route. Admin, API and auth paths are intentionally excluded so a
 * misconfigured redirect can never bypass access control.
 */

export interface RedirectServiceDeps {
  redirects?: SheetRepository<RedirectRow>;
  now?: () => number;
}

export interface RedirectView {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  isActive: boolean;
  hitCount: number;
  notes?: string;
  updatedAt: string;
}

function repository(deps: RedirectServiceDeps): SheetRepository<RedirectRow> {
  return deps.redirects ?? createRedirectsRepository();
}

function parseActive(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  return ["true", "1", "yes", "on"].includes(String(value ?? "").trim().toLowerCase());
}

export function toRedirectView(row: RedirectRow): RedirectView {
  return {
    id: row.id,
    fromPath: row.from_path,
    toPath: row.to_path,
    statusCode: Number(row.status_code) || 301,
    isActive: parseActive(row.is_active),
    hitCount: Number(row.hit_count) || 0,
    notes: row.notes || undefined,
    updatedAt: row.updated_at,
  };
}

function assertAllowedPath(path: string): void {
  if (isReservedRedirectPath(path)) {
    throw new ValidationError("Redirects cannot target admin, API, login or thank-you paths");
  }
}

export async function listRedirects(
  principal: Principal,
  deps: RedirectServiceDeps = {},
): Promise<RedirectView[]> {
  assertPermission(principal, "seo:read");
  const rows = await repository(deps).list();
  return rows
    .filter((row) => !row.archived_at)
    .map(toRedirectView)
    .sort((a, b) => a.fromPath.localeCompare(b.fromPath));
}

export async function getRedirect(
  principal: Principal,
  redirectId: string,
  deps: RedirectServiceDeps = {},
): Promise<RedirectView> {
  assertPermission(principal, "seo:read");
  const row = await repository(deps).findById(redirectId);
  if (!row || row.archived_at) throw new NotFoundError("Redirect not found");
  return toRedirectView(row);
}

export async function createRedirect(
  principal: Principal,
  rawInput: unknown,
  deps: RedirectServiceDeps = {},
): Promise<RedirectView> {
  assertPermission(principal, "seo:write");
  const input = redirectCreateSchema.parse(rawInput);
  const fromPath = normalizePath(input.fromPath);
  const toPath = normalizePath(input.toPath);
  assertAllowedPath(fromPath);
  assertAllowedPath(toPath);
  if (fromPath === toPath) throw new ValidationError("A redirect cannot point to itself");

  const redirects = repository(deps);
  const duplicate = await redirects.findOne(
    (row) => !row.archived_at && normalizePath(row.from_path) === fromPath,
  );
  if (duplicate) throw new ConflictError("A redirect already exists for that path");

  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const row: RedirectRow = {
    id: createId("RED"),
    from_path: fromPath,
    to_path: toPath,
    status_code: input.statusCode,
    redirect_type: input.statusCode === 301 || input.statusCode === 308 ? "permanent" : "temporary",
    is_active: input.isActive ? "TRUE" : "FALSE",
    hit_count: 0,
    notes: input.notes,
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };
  return toRedirectView(await redirects.create(row));
}

export async function updateRedirect(
  principal: Principal,
  redirectId: string,
  rawInput: unknown,
  deps: RedirectServiceDeps = {},
): Promise<RedirectView> {
  assertPermission(principal, "seo:write");
  const input = redirectUpdateSchema.parse(rawInput);
  const redirects = repository(deps);
  const existing = await redirects.findById(redirectId);
  if (!existing || existing.archived_at) throw new NotFoundError("Redirect not found");

  const patch: Partial<RedirectRow> = {
    updated_at: new Date(deps.now?.() ?? Date.now()).toISOString(),
    updated_by: principal.id,
  };
  if (input.fromPath !== undefined) {
    const fromPath = normalizePath(input.fromPath);
    assertAllowedPath(fromPath);
    const duplicate = await redirects.findOne(
      (row) => !row.archived_at && row.id !== redirectId && normalizePath(row.from_path) === fromPath,
    );
    if (duplicate) throw new ConflictError("A redirect already exists for that path");
    patch.from_path = fromPath;
  }
  if (input.toPath !== undefined) {
    const toPath = normalizePath(input.toPath);
    assertAllowedPath(toPath);
    patch.to_path = toPath;
  }
  if (input.statusCode !== undefined) {
    patch.status_code = input.statusCode;
    patch.redirect_type = input.statusCode === 301 || input.statusCode === 308 ? "permanent" : "temporary";
  }
  if (input.isActive !== undefined) patch.is_active = input.isActive ? "TRUE" : "FALSE";
  if (input.notes !== undefined) patch.notes = input.notes;

  const fromPath = normalizePath(patch.from_path ?? existing.from_path);
  const toPath = normalizePath(patch.to_path ?? existing.to_path);
  if (fromPath === toPath) throw new ValidationError("A redirect cannot point to itself");
  return toRedirectView(await redirects.update(redirectId, patch));
}

export async function archiveRedirect(
  principal: Principal,
  redirectId: string,
  deps: RedirectServiceDeps = {},
): Promise<RedirectView> {
  assertPermission(principal, "seo:write");
  const redirects = repository(deps);
  const existing = await redirects.findById(redirectId);
  if (!existing) throw new NotFoundError("Redirect not found");
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toRedirectView(
    await redirects.update(redirectId, {
      is_active: "FALSE",
      archived_at: nowIso,
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export interface ResolvedRedirect {
  toPath: string;
  statusCode: number;
}

async function listRedirectRowsCached(): Promise<RedirectRow[]> {
  "use cache";
  try {
    return await repository({}).list();
  } catch {
    return [];
  }
}

/**
 * Resolves the final target for a path, following up to 5 hops and refusing
 * cycles. Returns undefined when no active redirect applies.
 */
export async function resolveRedirect(
  fromPath: string,
  deps?: RedirectServiceDeps,
): Promise<ResolvedRedirect | undefined> {
  const start = normalizePath(fromPath);
  if (isReservedRedirectPath(start)) return undefined;

  let rows: RedirectRow[];
  try {
    rows = deps ? await repository(deps).list() : await listRedirectRowsCached();
  } catch {
    return undefined;
  }
  const active = new Map<string, RedirectRow>();
  for (const row of rows) {
    if (row.archived_at || !parseActive(row.is_active)) continue;
    active.set(normalizePath(row.from_path), row);
  }

  const seen = new Set<string>();
  let current = start;
  let lastStatus = 301;
  for (let hops = 0; hops < 5; hops += 1) {
    const match = active.get(current);
    if (!match) return undefined;
    if (seen.has(current)) return undefined;
    seen.add(current);
    lastStatus = Number(match.status_code) || 301;
    current = normalizePath(match.to_path);
    if (!active.has(current)) {
      return { toPath: current, statusCode: lastStatus };
    }
  }
  return undefined;
}
