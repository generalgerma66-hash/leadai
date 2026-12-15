/**
 * Core domain enums and entity shapes.
 *
 * These mirror the worksheet contract in `docs/google-sheets-schema.md`.
 * Repository mappers convert between these types and the flat sheet rows.
 * Timestamps are ISO 8601 UTC strings; dates are `YYYY-MM-DD`.
 */

import type { Role } from "@/config/permissions";

export type Id = string;
export type IsoTimestamp = string;
export type IsoDate = string;
export type JsonString = string;

/* ------------------------------------------------------------------ */
/* Enums                                                               */
/* ------------------------------------------------------------------ */

export const USER_STATUSES = ["active", "suspended", "invited", "disabled"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const LEAD_STATUSES = ["open", "won", "lost", "invalid", "duplicate"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_SOURCES = ["organic_search", "direct", "referral", "other"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const PRIORITIES = ["low", "normal", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ACTIVITY_TYPES = [
  "note",
  "call",
  "whatsapp",
  "email",
  "sms",
  "status_change",
  "assignment",
  "appointment",
  "system",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_DIRECTIONS = ["inbound", "outbound", "internal"] as const;
export type ActivityDirection = (typeof ACTIVITY_DIRECTIONS)[number];

export const FOLLOWUP_CHANNELS = ["call", "whatsapp", "email", "sms", "in_person"] as const;
export type FollowUpChannel = (typeof FOLLOWUP_CHANNELS)[number];

export const FOLLOWUP_STATUSES = ["pending", "completed", "missed", "cancelled"] as const;
export type FollowUpStatus = (typeof FOLLOWUP_STATUSES)[number];

export const APPOINTMENT_TYPES = [
  "hearing_test",
  "demo",
  "fitting",
  "follow_up",
  "home_visit",
] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

export const APPOINTMENT_STATUSES = [
  "scheduled",
  "confirmed",
  "completed",
  "no_show",
  "cancelled",
  "rescheduled",
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const CONTENT_STATUSES = [
  "draft",
  "in_review",
  "approved",
  "scheduled",
  "published",
  "archived",
] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const VERIFICATION_STATUSES = ["unverified", "verified", "rejected"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const MEDIA_VISIBILITIES = ["public", "private"] as const;
export type MediaVisibility = (typeof MEDIA_VISIBILITIES)[number];

export const NOTIFICATION_STATUSES = [
  "pending",
  "processing",
  "sent",
  "failed",
  "dead",
] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const JOB_STATUSES = ["running", "success", "failed", "partial"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

/* ------------------------------------------------------------------ */
/* Entities                                                            */
/* ------------------------------------------------------------------ */

export interface AuditFields {
  created_at: IsoTimestamp;
  created_by?: Id | "system";
  updated_at: IsoTimestamp;
  updated_by?: Id | "system";
  version: number;
}

export interface User extends AuditFields {
  id: Id;
  name: string;
  email: string;
  mobile?: string;
  role: Role;
  password_hash: string;
  password_changed_at?: IsoTimestamp;
  status: UserStatus;
  session_version: number;
  last_login_at?: IsoTimestamp;
  failed_login_count: number;
  locked_until?: IsoTimestamp;
}

export interface Lead extends AuditFields {
  id: Id;
  name: string;
  mobile: string;
  email?: string;
  message?: string;
  status: LeadStatus;
  source: LeadSource;
  priority: Priority;
  assigned_to?: Id;
  consent: boolean;
  consent_version: Id;
  consent_at: IsoTimestamp;
  converted_customer_id?: Id;
  archived_at?: IsoTimestamp;
}

export interface LeadActivity {
  id: Id;
  lead_id: Id;
  type: ActivityType;
  direction: ActivityDirection;
  summary: string;
  detail?: string;
  actor_id: Id | "system";
  created_at: IsoTimestamp;
}

export interface FollowUp extends AuditFields {
  id: Id;
  lead_id: Id;
  assigned_to: Id;
  channel: FollowUpChannel;
  status: FollowUpStatus;
  due_at: IsoTimestamp;
  notes?: string;
  completed_at?: IsoTimestamp;
}

export interface Appointment extends AuditFields {
  id: Id;
  lead_id?: Id;
  customer_id?: Id;
  type: AppointmentType;
  status: AppointmentStatus;
  scheduled_at: IsoTimestamp;
  assigned_to?: Id;
  location?: string;
  notes?: string;
}

export interface Media {
  id: Id;
  key: string;
  bucket: string;
  visibility: MediaVisibility;
  mime_type: string;
  size_bytes: number;
  alt_text?: string;
  uploaded_by: Id;
  created_at: IsoTimestamp;
}

export interface Notification {
  id: Id;
  channel: string;
  recipient: string;
  template: string;
  status: NotificationStatus;
  attempts: number;
  last_error?: string;
  created_at: IsoTimestamp;
  updated_at: IsoTimestamp;
}

export interface AuditLog {
  id: Id;
  actor_id: Id | "system";
  action: string;
  entity_type: string;
  entity_id?: Id;
  request_id?: string;
  ip_hash?: string;
  metadata?: JsonString;
  created_at: IsoTimestamp;
}
