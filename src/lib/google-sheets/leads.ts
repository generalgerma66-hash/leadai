import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Leads` worksheet repository. */

export interface LeadRow {
  lead_id: string;
  submission_id: string;
  customer_id?: string;
  customer_name: string;
  mobile_number: string;
  city?: string;
  state?: string;
  enquiry_type: string;
  product_interest?: string;
  product_interest_id?: string;
  source: string;
  medium?: string;
  campaign?: string;
  landing_page: string;
  referrer?: string;
  utm_source?: string;
  utm_term?: string;
  utm_content?: string;
  consent: string;
  consent_timestamp: string;
  consent_version: string;
  message?: string;
  stage_key: string;
  status: string;
  priority: string;
  assigned_to?: string;
  duplicate_of?: string;
  last_contacted_at?: string;
  next_follow_up_at?: string;
  lost_reason?: string;
  ip_hash?: string;
  user_agent?: string;
  form_duration_ms?: number | string;
  request_id: string;
  created_at: string;
  updated_at: string;
  created_by?: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const LEADS_SHEET = "Leads" as const;
export const LEADS_ID_COLUMN = "lead_id" as const;

export function createLeadsRepository(api: SheetsApi = getSheetsClient()): SheetRepository<LeadRow> {
  return createRepository<LeadRow>(api, {
    worksheet: LEADS_SHEET,
    idColumn: LEADS_ID_COLUMN,
    options: { cacheTtlMs: 15_000 },
  });
}

export function findLeadByMobile(
  repository: SheetRepository<LeadRow>,
  mobileNumber: string,
): Promise<LeadRow | undefined> {
  return repository.findOne(
    (lead) => lead.mobile_number === mobileNumber && !lead.archived_at,
  );
}
