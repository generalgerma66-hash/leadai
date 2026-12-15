import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Audit_Logs` worksheet repository. Append-only in application use. */

export interface AuditLogRow {
  audit_id: string;
  occurred_at: string;
  user_id?: string;
  actor_id?: string;
  actor_email?: string;
  actor_role?: string;
  action: string;
  entity_type?: string;
  entity_id?: string;
  summary: string;
  details?: string;
  changes_json?: string;
  outcome: string;
  error_code?: string;
  request_id?: string;
  ip_hash?: string;
  user_agent?: string;
  created_at: string;
}

export const AUDIT_LOGS_SHEET = "Audit_Logs" as const;
export const AUDIT_LOGS_ID_COLUMN = "audit_id" as const;

export function createAuditLogsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<AuditLogRow> {
  return createRepository<AuditLogRow>(api, {
    worksheet: AUDIT_LOGS_SHEET,
    idColumn: AUDIT_LOGS_ID_COLUMN,
    options: { enableCache: false },
  });
}
