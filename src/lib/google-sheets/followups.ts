import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Followups` worksheet repository. */

export interface FollowupRow {
  followup_id: string;
  lead_id?: string;
  customer_id?: string;
  assigned_to: string;
  channel?: string;
  priority?: string;
  due_date: string;
  reminder_type?: string;
  status: string;
  notes?: string;
  outcome?: string;
  completed_at?: string;
  completed_by?: string;
  reminder_sent_at?: string;
  created_at: string;
  created_by?: string;
  updated_at?: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const FOLLOWUPS_SHEET = "Followups" as const;
export const FOLLOWUPS_ID_COLUMN = "followup_id" as const;

export function createFollowupsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<FollowupRow> {
  return createRepository<FollowupRow>(api, {
    worksheet: FOLLOWUPS_SHEET,
    idColumn: FOLLOWUPS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findPendingFollowups(
  repository: SheetRepository<FollowupRow>,
  assignedTo?: string,
): Promise<FollowupRow[]> {
  return repository.filter(
    (followup) =>
      followup.status === "pending" &&
      !followup.archived_at &&
      (assignedTo === undefined || followup.assigned_to === assignedTo),
  );
}
