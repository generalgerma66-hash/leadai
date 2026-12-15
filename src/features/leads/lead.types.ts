/**
 * Typed row shapes for the leads feature worksheets.
 *
 * These mirror the canonical worksheet contract in `worksheets.json`. Sheet
 * values arrive as strings (reads use `UNFORMATTED_VALUE`), so numeric columns
 * that a caller may also supply as numbers are typed as `number | string`.
 */

import type { AppointmentRow } from "@/lib/google-sheets/appointments";
import type { CustomerRow } from "@/lib/google-sheets/customers";
import type { FollowupRow } from "@/lib/google-sheets/followups";

export const LEAD_STATUSES = [
  "new",
  "callback_pending",
  "contacted",
  "interested",
  "consultation_scheduled",
  "product_demonstration",
  "converted",
  "not_interested",
  "invalid_number",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_PRIORITIES = ["low", "normal", "high", "urgent"] as const;

export type LeadPriority = (typeof LEAD_PRIORITIES)[number];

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

export interface SubmissionKeyRow {
  id: string;
  key: string;
  scope: string;
  lead_id?: string;
  request_hash?: string;
  created_at: string;
  expires_at: string;
}

export interface LeadActivityRow {
  activity_id: string;
  lead_id?: string;
  customer_id?: string;
  activity_type: string;
  direction?: string;
  channel?: string;
  outcome?: string;
  description: string;
  metadata_json?: string;
  performed_by: string;
  created_at: string;
}

export interface ConsentLogRow {
  consent_id: string;
  lead_id?: string;
  consent_purpose: string;
  consent_text_version: string;
  consent_timestamp: string;
  source: string;
  withdrawn_at?: string;
}

export interface NotificationRow {
  notification_id: string;
  user_id?: string;
  type?: string;
  message?: string;
  read_status?: string;
  channel: string;
  recipient: string;
  template: string;
  subject?: string;
  payload_json: string;
  status: string;
  attempts: number | string;
  last_error?: string;
  provider_message_id?: string;
  related_entity_type?: string;
  related_entity_id?: string;
  scheduled_for: string;
  sent_at?: string;
  created_at: string;
  updated_at: string;
  version?: number | string;
}

export type LeadSubmissionOutcome =
  | "created"
  | "repeat_enquiry"
  | "duplicate_submission";

export interface LeadSubmissionResult {
  outcome: LeadSubmissionOutcome;
  leadId?: string;
}

export interface LeadRequestContext {
  requestId: string;
  ip?: string;
  userAgent?: string;
  referrer?: string;
  now?: number;
}

/** Minimal table surface the lead services depend on (easily faked in tests). */
export interface LeadTable<T> {
  list(): Promise<T[]>;
  append(record: T): Promise<T>;
  findById?(id: string): Promise<T | undefined>;
  updateById?(
    id: string,
    patch: Partial<T>,
    options?: { expectedVersion?: number },
  ): Promise<T>;
}

export interface LeadTables {
  leads: LeadTable<LeadRow>;
  submissionKeys: LeadTable<SubmissionKeyRow>;
  activities: LeadTable<LeadActivityRow>;
  notifications: LeadTable<NotificationRow>;
  consentLogs: LeadTable<ConsentLogRow>;
  followups: LeadTable<FollowupRow>;
  appointments?: LeadTable<AppointmentRow>;
  customers?: LeadTable<CustomerRow>;
}

export type { CustomerRow, FollowupRow };
