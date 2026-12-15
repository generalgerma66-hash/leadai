import "server-only";

import { createHash } from "node:crypto";

import { tryGetServerEnv } from "@/config/env";
import { assertPermission, type Principal } from "@/lib/auth/guards";
import { createAuditLogsRepository, type AuditLogRow } from "@/lib/google-sheets/audit-logs";
import { logger } from "@/lib/logging";
import { redact } from "@/lib/logging/redact";
import { createId } from "@/lib/utils/id";

/**
 * Append-only security/operations audit trail backed by `Audit_Logs`.
 *
 * Recording is best-effort: an audit write failure is logged (redacted) and
 * never blocks the primary operation. Details/changes are redacted and
 * truncated before storage; callers must still avoid passing secrets/PII.
 */

export interface AuditRepository {
  create(row: AuditLogRow): Promise<AuditLogRow>;
  list(): Promise<AuditLogRow[]>;
}

export class InMemoryAuditRepository implements AuditRepository {
  readonly rows: AuditLogRow[] = [];

  async create(row: AuditLogRow): Promise<AuditLogRow> {
    this.rows.push(row);
    return row;
  }

  async list(): Promise<AuditLogRow[]> {
    return [...this.rows];
  }
}

export function createSheetsAuditRepository(): AuditRepository {
  const repository = createAuditLogsRepository();
  return {
    create: (row) => repository.create(row),
    list: () => repository.list(),
  };
}

let defaultRepository: AuditRepository | null = null;

export function getAuditRepository(): AuditRepository {
  if (!defaultRepository) defaultRepository = createSheetsAuditRepository();
  return defaultRepository;
}

export function resetAuditRepositoryForTests(): void {
  defaultRepository = null;
}

export function hashIpAddress(ip: string | undefined, secret?: string): string | undefined {
  if (!ip || ip === "unknown") return undefined;
  const signingSecret = secret ?? tryGetServerEnv()?.SESSION_SECRET ?? "";
  return createHash("sha256").update(`${signingSecret}:${ip}`).digest("hex").slice(0, 32);
}

export interface RecordAuditEventInput {
  actor?: Principal & { email?: string };
  actorId?: string;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  summary: string;
  details?: Record<string, unknown>;
  changes?: Record<string, unknown>;
  outcome?: "success" | "failure" | string;
  errorCode?: string;
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

export interface RecordAuditDeps {
  repository?: AuditRepository;
  now?: () => number;
  ipHashSecret?: string;
}

function truncateJson(value: unknown, maxChars = 4000): string | undefined {
  if (value === undefined) return undefined;
  const text = JSON.stringify(redact(value) ?? null);
  return text.length <= maxChars ? text : `${text.slice(0, maxChars - 20)}…[truncated]`;
}

export async function recordAuditEvent(
  input: RecordAuditEventInput,
  deps: RecordAuditDeps = {},
): Promise<boolean> {
  try {
    const repository = deps.repository ?? getAuditRepository();
    const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
    const actor = input.actor;
    await repository.create({
      audit_id: createId("AUD"),
      occurred_at: nowIso,
      user_id: actor?.id ?? input.actorId,
      actor_id: actor?.id ?? input.actorId,
      actor_email: actor && "email" in actor ? actor.email : input.actorEmail,
      actor_role: actor?.role ?? input.actorRole,
      action: input.action.slice(0, 120),
      entity_type: input.entityType?.slice(0, 80),
      entity_id: input.entityId?.slice(0, 160),
      summary: input.summary.slice(0, 500),
      details: truncateJson(input.details),
      changes_json: truncateJson(input.changes),
      outcome: input.outcome ?? "success",
      error_code: input.errorCode?.slice(0, 80),
      request_id: input.requestId?.slice(0, 80),
      ip_hash: hashIpAddress(input.ip, deps.ipHashSecret),
      user_agent: input.userAgent?.slice(0, 300),
      created_at: nowIso,
    });
    return true;
  } catch (error) {
    logger.warn("Failed to record audit event", {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export interface AuditListFilters {
  action?: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
  outcome?: string;
  limit?: number;
}

export async function listAuditEvents(
  principal: Principal,
  filters: AuditListFilters = {},
  deps: RecordAuditDeps = {},
): Promise<AuditLogRow[]> {
  assertPermission(principal, "audit:read");
  const repository = deps.repository ?? getAuditRepository();
  const rows = await repository.list();
  const limit = Math.min(500, Math.max(1, Math.trunc(filters.limit ?? 100)));
  return rows
    .filter((row) => (filters.action ? row.action === filters.action : true))
    .filter((row) => (filters.entityType ? row.entity_type === filters.entityType : true))
    .filter((row) => (filters.entityId ? row.entity_id === filters.entityId : true))
    .filter((row) => (filters.userId ? row.actor_id === filters.userId || row.user_id === filters.userId : true))
    .filter((row) => (filters.outcome ? row.outcome === filters.outcome : true))
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, limit);
}
