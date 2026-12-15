import "server-only";

import { assertPermission, type Principal } from "@/lib/auth/guards";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  createKeywordsRepository,
  normalizeKeyword,
  type KeywordRow,
} from "@/lib/google-sheets/keywords";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { parseNumber } from "@/lib/sheets/values";
import { createId } from "@/lib/utils/id";

import {
  computeKeywordCtrPercent,
  keywordCreateSchema,
  keywordUpdateSchema,
  type KeywordGscMetric,
  type KeywordIntent,
  type KeywordStatus,
} from "./keyword.schema";

/**
 * Keyword inventory management.
 *
 * Volumes/difficulty are accepted only with a documented source. Impressions,
 * clicks, CTR and positions are populated from Search Console or a manual
 * observation; the platform never invents them.
 */

export interface KeywordServiceDeps {
  keywords?: SheetRepository<KeywordRow>;
  now?: () => number;
}

export interface KeywordView {
  id: string;
  keyword: string;
  normalizedKeyword: string;
  intent: string;
  location?: string;
  state?: string;
  topic?: string;
  priority: number;
  targetUrl?: string;
  status: string;
  impressions: number;
  clicks: number;
  ctrPercent: number;
  averagePosition?: number;
  currentPosition?: number;
  monthlyVolume?: number;
  volumeSource?: string;
  lastUpdated?: string;
  positionUpdatedAt?: string;
  notes?: string;
  updatedAt: string;
}

export interface KeywordFilters {
  q?: string;
  intent?: string;
  status?: string;
  topic?: string;
}

function repository(deps: KeywordServiceDeps): SheetRepository<KeywordRow> {
  return deps.keywords ?? createKeywordsRepository();
}

export function toKeywordView(row: KeywordRow): KeywordView {
  return {
    id: row.keyword_id,
    keyword: row.keyword,
    normalizedKeyword: row.normalized_keyword,
    intent: row.intent ?? "informational",
    location: row.location || undefined,
    state: row.state || undefined,
    topic: row.topic || undefined,
    priority: parseNumber(String(row.priority)) ?? 3,
    targetUrl: row.target_url || undefined,
    status: row.status ?? "idea",
    impressions: parseNumber(String(row.impressions)) ?? 0,
    clicks: parseNumber(String(row.clicks)) ?? 0,
    ctrPercent: parseNumber(String(row.ctr)) ?? 0,
    averagePosition: parseNumber(String(row.average_position)) ?? undefined,
    currentPosition: parseNumber(String(row.current_position)) ?? undefined,
    monthlyVolume: parseNumber(String(row.monthly_volume)) ?? undefined,
    volumeSource: row.volume_source || undefined,
    lastUpdated: row.last_updated || undefined,
    positionUpdatedAt: row.position_updated_at || undefined,
    notes: row.notes || undefined,
    updatedAt: row.updated_at,
  };
}

export async function listKeywords(
  principal: Principal,
  filters: KeywordFilters = {},
  deps: KeywordServiceDeps = {},
): Promise<KeywordView[]> {
  assertPermission(principal, "keywords:read");
  const query = filters.q?.trim().toLowerCase();
  const rows = await repository(deps).list();
  return rows
    .filter((row) => !row.archived_at)
    .filter((row) => (filters.intent ? row.intent === filters.intent : true))
    .filter((row) => (filters.status ? row.status === filters.status : true))
    .filter((row) => (filters.topic ? row.topic === filters.topic : true))
    .filter((row) =>
      query
        ? row.keyword.toLowerCase().includes(query) ||
          (row.topic ?? "").toLowerCase().includes(query) ||
          (row.target_url ?? "").toLowerCase().includes(query)
        : true,
    )
    .map(toKeywordView)
    .sort((a, b) => a.keyword.localeCompare(b.keyword));
}

export async function getKeyword(
  principal: Principal,
  keywordId: string,
  deps: KeywordServiceDeps = {},
): Promise<KeywordView> {
  assertPermission(principal, "keywords:read");
  const row = await repository(deps).findById(keywordId);
  if (!row || row.archived_at) throw new NotFoundError("Keyword not found");
  return toKeywordView(row);
}

export async function createKeyword(
  principal: Principal,
  input: unknown,
  deps: KeywordServiceDeps = {},
): Promise<KeywordView> {
  assertPermission(principal, "keywords:write");
  const parsed = keywordCreateSchema.parse(input);
  const repositoryRef = repository(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();

  const duplicate = await repositoryRef.findOne(
    (row) => row.normalized_keyword === parsed.normalized_keyword && !row.archived_at,
  );
  if (duplicate) throw new ConflictError("That keyword is already in the inventory");

  const row: KeywordRow = {
    keyword_id: createId("KW"),
    keyword: parsed.keyword,
    normalized_keyword: parsed.normalized_keyword,
    location: parsed.location,
    state: parsed.state,
    intent: parsed.intent,
    topic: parsed.topic,
    priority: parsed.priority,
    target_url: parsed.target_url,
    language: parsed.language,
    monthly_volume: parsed.monthly_volume,
    volume_source: parsed.volume_source,
    difficulty: parsed.difficulty,
    difficulty_source: parsed.difficulty_source,
    impressions: 0,
    clicks: 0,
    ctr: 0,
    status: parsed.status,
    notes: parsed.notes,
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };
  return toKeywordView(await repositoryRef.create(row));
}

export async function updateKeyword(
  principal: Principal,
  keywordId: string,
  input: unknown,
  deps: KeywordServiceDeps = {},
): Promise<KeywordView> {
  assertPermission(principal, "keywords:write");
  const parsed = keywordUpdateSchema.parse(input);
  const repositoryRef = repository(deps);
  const existing = await repositoryRef.findById(keywordId);
  if (!existing || existing.archived_at) throw new NotFoundError("Keyword not found");
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();

  const patch: Partial<KeywordRow> = { updated_at: nowIso, updated_by: principal.id };
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined) (patch as Record<string, unknown>)[key] = value;
  }
  if (parsed.keyword !== undefined) {
    const normalized = normalizeKeyword(parsed.keyword);
    const duplicate = await repositoryRef.findOne(
      (row) =>
        row.normalized_keyword === normalized &&
        row.keyword_id !== keywordId &&
        !row.archived_at,
    );
    if (duplicate) throw new ConflictError("That keyword is already in the inventory");
    patch.normalized_keyword = normalized;
  }
  return toKeywordView(await repositoryRef.update(keywordId, patch));
}

export async function archiveKeyword(
  principal: Principal,
  keywordId: string,
  deps: KeywordServiceDeps = {},
): Promise<KeywordView> {
  assertPermission(principal, "keywords:write");
  const repositoryRef = repository(deps);
  const existing = await repositoryRef.findById(keywordId);
  if (!existing) throw new NotFoundError("Keyword not found");
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toKeywordView(
    await repositoryRef.update(keywordId, {
      status: "archived",
      archived_at: nowIso,
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export interface ApplyGscMetricsResult {
  updated: KeywordView[];
  unmatched: string[];
}

/**
 * Applies Search Console query metrics to matching keywords. This is the only
 * path that writes impressions/clicks/CTR/position automatically, and it uses
 * exact normalized-query matching so metrics are never attributed loosely.
 */
export async function applyGscMetrics(
  principal: Principal,
  metrics: readonly KeywordGscMetric[],
  deps: KeywordServiceDeps = {},
): Promise<ApplyGscMetricsResult> {
  assertPermission(principal, "keywords:write");
  const repositoryRef = repository(deps);
  const rows = await repositoryRef.list();
  const active = rows.filter((row) => !row.archived_at);
  const byNormalized = new Map(active.map((row) => [row.normalized_keyword, row]));
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const updated: KeywordView[] = [];
  const unmatched: string[] = [];

  for (const metric of metrics) {
    const normalized = normalizeKeyword(metric.query);
    const row = byNormalized.get(normalized);
    if (!row) {
      unmatched.push(metric.query);
      continue;
    }
    const ctrPercent =
      metric.ctrPercent ?? computeKeywordCtrPercent(metric.clicks, metric.impressions);
    const patch: Partial<KeywordRow> = {
      impressions: Math.round(metric.impressions),
      clicks: Math.round(metric.clicks),
      ctr: ctrPercent,
      last_updated: nowIso,
      updated_at: nowIso,
      updated_by: principal.id,
    };
    if (metric.position !== undefined) {
      patch.average_position = Math.round(metric.position * 100) / 100;
      patch.current_position = Math.round(metric.position);
      patch.position_updated_at = nowIso;
    }
    updated.push(toKeywordView(await repositoryRef.update(row.keyword_id, patch)));
  }

  return { updated, unmatched };
}

export const KEYWORD_INTENT_LABELS: Record<KeywordIntent, string> = {
  informational: "Informational",
  commercial: "Commercial investigation",
  transactional: "Transactional",
  local: "Local",
  navigational: "Navigational",
};

export const KEYWORD_STATUS_LABELS: Record<KeywordStatus, string> = {
  idea: "Idea",
  approved: "Approved",
  in_progress: "In progress",
  published: "Published",
  monitoring: "Monitoring",
  archived: "Archived",
};

export function assertKeywordTargetIsSiteRelative(value: string | undefined): void {
  if (value && !value.startsWith("/")) {
    throw new ValidationError("Target URL should be a site path such as /hearing-aid-prices");
  }
}
