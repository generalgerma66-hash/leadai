# Google Sheets Data Store — Worksheet Specification

**Status:** Proposed for approval  
**Last updated:** 12 December 2026  
**Scope:** Phase 1 system of record for HearLead AI

---

## 0. Canonical schema (superset migration)

`src/lib/sheets/worksheets.json` is the machine-readable source of truth for
worksheet names and header order; header validation and the setup script read
from it. It now carries a **superset** of the Phase 1 contract:

- The 17 canonical worksheets: `Users`, `Customers`, `Leads`, `Lead_Activities`,
  `Lead_Assignments`, `Followups`, `Appointments`, `Products`, `Brands`,
  `Categories`, `Blog_Posts`, `SEO_Keywords`, `Locations`, `Consent_Logs`,
  `Notifications`, `Audit_Logs`, `Settings`.
- Retained supporting worksheets used by the app: `SubmissionKeys` (idempotency),
  `ConsentVersions`, `PipelineStages`, `Pages`, `Media`, `AiJobs`, `SystemJobs`.
- Security/ops columns required by the app (optimistic `version`,
  `submission_id`, lockout counters, notification outbox fields, `archived_at`)
  are kept as additive columns even where the summary tables below omit them.
- Primary keys are entity-prefixed columns (`user_id`, `lead_id`, `customer_id`,
  `product_id`, `post_id`, …); the generic table engine takes the key column as
  a parameter. `Settings` is keyed by `setting_key`.

Rename map from the original 22-sheet draft:

| Old worksheet | Canonical worksheet |
| --- | --- |
| `LeadActivities` | `Lead_Activities` |
| `FollowUps` | `Followups` |
| `BlogPosts` | `Blog_Posts` |
| `Keywords` | `SEO_Keywords` |
| `AuditLogs` | `Audit_Logs` |

Typed repositories over this contract live in `src/lib/google-sheets/`
(`users`, `customers`, `leads`, `products`, `blogs`, `followups`) and expose an
entity API that can later be backed by PostgreSQL. The per-table definitions
below remain the descriptive reference for fields and semantics.

---

## 1. Why this document exists

Google Sheets is the Phase 1 application data store. It is a shared spreadsheet service, not a relational database. This document defines the worksheet contracts, identifiers, consistency rules, quotas and operational limits so the implementation is predictable and honest about what Sheets cannot guarantee.

**Key statement:** Google Sheets provides atomicity for a single API request, but it does **not** provide cross-request transactions, unique constraints, foreign keys, joins, indexes, row locking or strong multi-writer isolation. The application must not claim otherwise.

---

## 2. Spreadsheet setup

1. Create one spreadsheet named `HearLead AI — Production Data`.
2. Create the worksheets listed below with the exact names and header rows.
3. Share the spreadsheet with the Google service account as **Editor**.
4. Enable the Google Sheets API in the Google Cloud project.
5. Freeze row 1, bold the header row, set data validation for enum columns, and protect the header row.
6. Prefer editing through the app. Manual edits can break row mappings and bypass audit logging.
7. Keep a separate spreadsheet for staging if needed; never test against production data.
8. Store the spreadsheet ID and service-account credentials only in server environment variables.

The canonical header definitions live in `src/lib/sheets/schema.ts`. The setup/health check must fail clearly if a worksheet is missing or headers do not match.

### Conventions

| Concern | Convention |
| --- | --- |
| IDs | Prefixed ULIDs, stored as text: `USR_…`, `LEAD_…`, `CUS_…`, `PROD_…`, `MED_…`, etc. Never use row numbers as IDs. |
| Timestamps | ISO 8601 UTC strings, e.g. `2026-12-12T09:30:00.000Z`. Convert to `Asia/Kolkata` in the UI. |
| Dates | ISO date strings (`YYYY-MM-DD`) for date-only business fields. |
| Booleans | `TRUE` / `FALSE` text values. |
| Enums | Lowercase `snake_case` values validated by Zod. |
| JSON | Stringified JSON with a schema version when structure may evolve, e.g. `{"v":1,"items":[]}`. |
| Money | Integer paise or decimal string in INR; never floating-point calculations in the UI. Store currency explicitly in the column name/notes when needed. |
| Writes | Use `valueInputOption=RAW` to prevent formula injection. Never use `USER_ENTERED` for user input. |
| Reads | Use `valueRenderOption=UNFORMATTED_VALUE` and `majorDimension=ROWS`. |
| Deletes | Soft delete via `archived_at` or status. Audit logs are append-only. |
| Updates | Use the `version` column for optimistic concurrency; retry once on conflict. |
| Headers | Row 1 only; exact names as specified. Access columns by header name, not hard-coded index. |
| Row order | Append-only for transactional sheets. Do not sort production sheets manually. |

---

## 3. Worksheet catalogue

| # | Worksheet | Purpose | Growth |
| --- | --- | --- | --- |
| 1 | `Users` | Staff accounts, roles, password hashes, lockout | Low |
| 2 | `Leads` | Enquiries and sales lifecycle | High |
| 3 | `LeadActivities` | Calls, notes, status changes, repeat enquiries | High |
| 4 | `Customers` | Converted customers | Medium |
| 5 | `FollowUps` | Scheduled follow-up tasks | Medium |
| 6 | `Appointments` | Hearing tests, demos, fittings | Medium |
| 7 | `PipelineStages` | Configurable sales stages | Low |
| 8 | `Brands` | Hearing-aid brands | Low |
| 9 | `Categories` | Product styles/technologies | Low |
| 10 | `Products` | Product catalogue and verified specs | Medium |
| 11 | `Locations` | State/city landing pages | Medium |
| 12 | `BlogPosts` | Articles and editorial workflow | Medium |
| 13 | `Pages` | Static/legal pages | Low |
| 14 | `Keywords` | SEO keyword inventory | Medium |
| 15 | `Media` | Tigris object metadata | High |
| 16 | `AiJobs` | AI generation history and cost | Medium |
| 17 | `ConsentVersions` | Versioned callback consent text | Low |
| 18 | `Settings` | Non-secret configuration | Low |
| 19 | `Notifications` | Notification outbox and retry state | High |
| 20 | `SubmissionKeys` | Idempotency keys for public submissions | High |
| 21 | `AuditLogs` | Append-only admin/security audit trail | Very high |
| 22 | `SystemJobs` | Backup, retry, reminder and sync job runs | Medium |

### Enum reference

- **Role:** `super_admin`, `seo_manager`, `content_editor`, `sales_manager`, `sales_executive`, `audiologist_reviewer`
- **User status:** `active`, `suspended`, `invited`, `disabled`
- **Lead status:** `open`, `won`, `lost`, `invalid`, `duplicate`
- **Lead source:** `organic_search`, `direct`, `referral`, `other` (attribution is honest; no fabricated keyword attribution)
- **Priority:** `low`, `normal`, `high`
- **Activity type:** `note`, `call`, `whatsapp`, `email`, `sms`, `status_change`, `assignment`, `appointment`, `system`
- **Activity direction:** `inbound`, `outbound`, `internal`
- **Follow-up channel:** `call`, `whatsapp`, `email`, `sms`, `in_person`
- **Follow-up status:** `pending`, `completed`, `missed`, `cancelled`
- **Appointment type:** `hearing_test`, `demo`, `fitting`, `follow_up`, `home_visit`
- **Appointment status:** `scheduled`, `confirmed`, `completed`, `no_show`, `cancelled`, `rescheduled`
- **Content status:** `draft`, `in_review`, `approved`, `scheduled`, `published`, `archived`
- **Verification status:** `unverified`, `verified`, `rejected`
- **Media visibility:** `public`, `private`
- **Notification status:** `pending`, `processing`, `sent`, `failed`, `dead`
- **Job status:** `running`, `success`, `failed`, `partial`

---

## 4. Worksheet definitions

### 4.1 `Users`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `USR_…` |
| `name` | text | yes | Display name |
| `email` | text | yes | Normalised lowercase; logical unique key |
| `mobile` | text | no | E.164 or normalised Indian number |
| `role` | enum | yes | Role key |
| `password_hash` | text | yes | `scrypt$N$r$p$salt$hash`; never logged or exported |
| `password_changed_at` | timestamp | no | Required after first login |
| `status` | enum | yes | `active` / `suspended` / `invited` / `disabled` |
| `session_version` | integer | yes | Increment to revoke sessions |
| `last_login_at` | timestamp | no | Updated on successful login |
| `failed_login_count` | integer | yes | Reset on success |
| `locked_until` | timestamp | no | Temporary lockout |
| `created_at` | timestamp | yes | |
| `created_by` | text | no | User ID or `system` |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | no | User ID or `system` |
| `version` | integer | yes | Optimistic concurrency |

No `archived_at`; suspension/disable is used instead to preserve history.

### 4.2 `Leads`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `LEAD_…` |
| `submission_id` | text | yes | Client-generated UUID for idempotency |
| `name` | text | yes | 2–80 chars, cleaned |
| `mobile` | text | yes | Normalised 10-digit Indian mobile |
| `consent` | boolean | yes | Must be `TRUE` |
| `consent_text_version` | text | yes | FK to `ConsentVersions.version` |
| `consent_at` | timestamp | yes | Server timestamp |
| `source` | enum | yes | Default `organic_search` |
| `landing_page` | text | yes | Path only, no query PII |
| `referrer` | text | no | Truncated; may be stripped by browsers |
| `utm_source` | text | no | Only if present; never invented |
| `utm_medium` | text | no | |
| `utm_campaign` | text | no | |
| `utm_term` | text | no | |
| `utm_content` | text | no | |
| `city` | text | no | Optional, user-provided |
| `state` | text | no | Optional, user-provided |
| `product_interest_id` | text | no | FK to `Products.id` |
| `product_interest_label` | text | no | Snapshot for history |
| `message` | text | no | Max 500 chars; no medical history required |
| `stage_key` | text | yes | FK to `PipelineStages.key`; default `new` |
| `status` | enum | yes | `open` initially |
| `priority` | enum | yes | Default `normal` |
| `assigned_to` | text | no | FK to `Users.id` |
| `duplicate_of` | text | no | FK to `Leads.id` |
| `last_contacted_at` | timestamp | no | |
| `next_follow_up_at` | timestamp | no | Denormalised for queue |
| `converted_customer_id` | text | no | FK to `Customers.id` |
| `lost_reason` | text | no | Required when status `lost` |
| `ip_hash` | text | no | Salted SHA-256; never raw IP |
| `user_agent` | text | no | Truncated; abuse diagnostics |
| `form_duration_ms` | integer | no | Anti-spam signal |
| `request_id` | text | yes | Trace ID |
| `created_at` | timestamp | yes | |
| `updated_at` | timestamp | yes | |
| `created_by` | text | no | `public_form` or user ID |
| `updated_by` | text | no | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | Soft archive only |

### 4.3 `LeadActivities`

Append-only activity timeline.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `ACT_…` |
| `lead_id` | text | no | FK |
| `customer_id` | text | no | FK |
| `type` | enum | yes | |
| `direction` | enum | yes | |
| `channel` | text | no | e.g. `phone`, `whatsapp` |
| `outcome` | text | no | e.g. `connected`, `no_answer`, `callback_requested` |
| `summary` | text | yes | Max 2000 chars; avoid unnecessary medical detail |
| `occurred_at` | timestamp | yes | |
| `metadata_json` | json | no | Small, non-secret metadata |
| `created_by` | text | yes | User ID or `system` |
| `created_at` | timestamp | yes | |

### 4.4 `Customers`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `CUS_…` |
| `lead_id` | text | no | Source lead |
| `name` | text | yes | |
| `mobile` | text | yes | |
| `email` | text | no | |
| `address_line1` | text | no | Only if voluntarily provided |
| `address_line2` | text | no | |
| `city` | text | no | |
| `state` | text | no | |
| `pincode` | text | no | |
| `primary_product_id` | text | no | FK to `Products.id` |
| `purchase_date` | date | no | |
| `invoice_number` | text | no | Business data |
| `invoice_media_id` | text | no | FK to `Media.id` (private) |
| `warranty_until` | date | no | |
| `assigned_audiologist_id` | text | no | FK to `Users.id` |
| `status` | enum | yes | `active` / `inactive` |
| `consent_to_contact` | boolean | yes | Preserve original consent evidence on the lead |
| `notes_summary` | text | no | Minimise sensitive clinical details |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.5 `FollowUps`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `FU_…` |
| `lead_id` | text | no | FK |
| `customer_id` | text | no | FK |
| `assigned_to` | text | yes | FK to `Users.id` |
| `channel` | enum | yes | |
| `priority` | enum | yes | |
| `due_at` | timestamp | yes | |
| `status` | enum | yes | `pending` initially |
| `notes` | text | no | |
| `outcome` | text | no | |
| `completed_at` | timestamp | no | |
| `completed_by` | text | no | |
| `reminder_sent_at` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.6 `Appointments`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `APPT_…` |
| `lead_id` | text | no | FK |
| `customer_id` | text | no | FK |
| `type` | enum | yes | |
| `scheduled_at` | timestamp | yes | Store UTC; display IST |
| `duration_minutes` | integer | yes | Default 30 |
| `location_type` | enum | yes | `clinic` / `home` / `online` |
| `location_name` | text | no | Use verified business location only |
| `address` | text | no | Only if genuinely provided |
| `audiologist_id` | text | no | FK to `Users.id` |
| `status` | enum | yes | `scheduled` initially |
| `notes` | text | no | |
| `reschedule_reason` | text | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.7 `PipelineStages`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `STG_…` |
| `key` | text | yes | Stable logical key, e.g. `new`, `contacted` |
| `label` | text | yes | Display label |
| `description` | text | no | |
| `sort_order` | integer | yes | |
| `is_terminal` | boolean | yes | |
| `is_won` | boolean | yes | |
| `color` | text | no | UI token, not free-form CSS |
| `active` | boolean | yes | |
| `created_at` | timestamp | yes | |
| `updated_at` | timestamp | yes | |
| `version` | integer | yes | |

### 4.8 `Brands`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `BRD_…` |
| `name` | text | yes | |
| `slug` | text | yes | Unique logical key |
| `logo_media_id` | text | no | Public media |
| `description` | text | no | Verified factual content only |
| `website_url` | text | no | Official brand URL |
| `status` | enum | yes | |
| `seo_title` | text | no | |
| `seo_description` | text | no | |
| `sort_order` | integer | yes | |
| `reviewed_by` | text | no | FK to `Users.id` |
| `reviewed_at` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `published_at` | timestamp | no | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.9 `Categories`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `CAT_…` |
| `name` | text | yes | |
| `slug` | text | yes | Unique logical key |
| `category_type` | enum | yes | `style` / `technology` / `accessory` |
| `description` | text | no | |
| `image_media_id` | text | no | Public media |
| `parent_id` | text | no | Self-reference |
| `sort_order` | integer | yes | |
| `status` | enum | yes | |
| `seo_title` | text | no | |
| `seo_description` | text | no | |
| `reviewed_by` | text | no | |
| `reviewed_at` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `published_at` | timestamp | no | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.10 `Products`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `PROD_…` |
| `name` | text | yes | |
| `slug` | text | yes | Unique logical key |
| `brand_id` | text | yes | FK |
| `category_id` | text | yes | FK |
| `short_description` | text | no | |
| `description_markdown` | text | no | Sanitised Markdown |
| `features_json` | json | no | Verified feature array only |
| `specifications_json` | json | no | Verified key/value specs only |
| `price_min` | integer | no | INR; null means price on request |
| `price_max` | integer | no | INR |
| `price_note` | text | no | e.g. fitting/warranty variation disclaimer |
| `image_media_ids_json` | json | no | Array of public media IDs |
| `brochure_media_id` | text | no | Public or private based on content |
| `status` | enum | yes | |
| `is_featured` | boolean | yes | |
| `seo_title` | text | no | |
| `seo_description` | text | no | |
| `content_source_url` | text | no | Official source used for verification |
| `verified_by` | text | no | FK to reviewer |
| `verified_at` | timestamp | no | |
| `reviewed_by` | text | no | |
| `reviewed_at` | timestamp | no | |
| `published_at` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

Publishing rules: no fabricated specs, no invented prices, no invented certifications or medical claims. If price is unknown, display “Price on request” and omit `offers` from JSON-LD.

### 4.11 `Locations`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `LOC_…` |
| `state` | text | yes | Official state/UT name |
| `state_slug` | text | yes | |
| `city` | text | yes | |
| `city_slug` | text | yes | |
| `service_area` | text | no | Human-readable service description |
| `page_title` | text | yes | |
| `h1` | text | yes | |
| `content_markdown` | text | yes | Must be unique and substantive |
| `clinic_name` | text | no | Real, verified name only |
| `clinic_address` | text | no | Real, verified address only |
| `clinic_phone` | text | no | Real business line only |
| `clinic_map_url` | text | no | Verified link only |
| `is_physical_clinic` | boolean | yes | Drives LocalBusiness eligibility |
| `status` | enum | yes | |
| `seo_title` | text | no | |
| `seo_description` | text | no | |
| `content_reviewed_by` | text | no | Required before publish |
| `content_reviewed_at` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `published_at` | timestamp | no | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

Location-page policy is in [`seo-content.md`](./seo-content.md). No fake addresses or doorway pages.

### 4.12 `BlogPosts`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `POST_…` |
| `slug` | text | yes | Unique logical key |
| `title` | text | yes | |
| `excerpt` | text | no | |
| `content_markdown` | text | no | Sanitised rendering |
| `author_id` | text | yes | FK |
| `reviewer_id` | text | no | FK; required before publish for medical content |
| `reviewed_at` | timestamp | no | |
| `status` | enum | yes | |
| `hero_media_id` | text | no | Public media |
| `hero_alt` | text | no | Required if hero image exists |
| `category` | text | no | |
| `tags_json` | json | no | Array of tags |
| `seo_title` | text | no | |
| `seo_description` | text | no | |
| `canonical_url` | text | no | Only for intentional syndication |
| `noindex` | boolean | yes | Default `FALSE` |
| `reading_minutes` | integer | no | |
| `ai_assisted` | boolean | yes | |
| `ai_job_id` | text | no | FK to `AiJobs.id` |
| `published_at` | timestamp | no | |
| `scheduled_for` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.13 `Pages`

Static, legal and about pages. Same lifecycle as blog content.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `PAGE_…` |
| `path` | text | yes | Logical unique key, e.g. `/privacy` |
| `title` | text | yes | |
| `excerpt` | text | no | |
| `content_markdown` | text | no | |
| `status` | enum | yes | |
| `reviewer_id` | text | no | Required for legal/medical statements |
| `reviewed_at` | timestamp | no | |
| `seo_title` | text | no | |
| `seo_description` | text | no | |
| `og_media_id` | text | no | |
| `canonical_path` | text | no | |
| `noindex` | boolean | yes | |
| `published_at` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.14 `Keywords`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `KW_…` |
| `keyword` | text | yes | |
| `normalized_keyword` | text | yes | Lowercase/trimmed; logical unique key |
| `intent` | enum | yes | `informational` / `commercial` / `transactional` / `local` / `navigational` |
| `topic` | text | no | Cluster/topic |
| `priority` | integer | yes | 1–5 |
| `target_url` | text | no | |
| `state` | text | no | Indian state/UT or `ALL` |
| `language` | text | yes | Default `en-IN` |
| `monthly_volume` | integer | no | Only with a documented source |
| `volume_source` | text | no | Never fabricate |
| `difficulty` | integer | no | Only with a documented source |
| `difficulty_source` | text | no | |
| `current_position` | number | no | From GSC or manual observation |
| `position_updated_at` | timestamp | no | |
| `status` | enum | yes | `idea` / `approved` / `in_progress` / `published` / `monitoring` / `archived` |
| `notes` | text | no | |
| `created_at` | timestamp | yes | |
| `created_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `updated_by` | text | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.15 `Media`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `MED_…` |
| `storage_key` | text | yes | Server-generated Tigris key |
| `bucket` | enum | yes | `public` / `private` |
| `visibility` | enum | yes | `public` / `private` |
| `url` | text | no | CDN URL for public assets only |
| `original_filename` | text | yes | Sanitised |
| `mime_type` | text | yes | Allowlisted |
| `size_bytes` | integer | yes | |
| `width` | integer | no | Images |
| `height` | integer | no | Images |
| `alt_text` | text | no | Required for content images |
| `caption` | text | no | |
| `folder` | text | yes | `products` / `brands` / `blog` / `documents` / `backups` |
| `checksum_sha256` | text | no | Integrity |
| `uploaded_by` | text | yes | FK |
| `status` | enum | yes | `active` / `deleted` |
| `created_at` | timestamp | yes | |
| `updated_at` | timestamp | yes | |
| `version` | integer | yes | |
| `archived_at` | timestamp | no | |

### 4.16 `AiJobs`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `AI_…` |
| `type` | enum | yes | `brief` / `outline` / `meta` / `draft` / `faq` / `cluster` |
| `prompt_version` | text | yes | |
| `model` | text | yes | From env/config, not hard-coded |
| `provider` | text | yes | `openai` initially |
| `input_json` | json | yes | No customer PII |
| `output_text` | text | no | |
| `output_json` | json | no | Validated structured output |
| `status` | enum | yes | `pending` / `running` / `succeeded` / `failed` / `rejected` |
| `tokens_input` | integer | no | |
| `tokens_output` | integer | no | |
| `cost_estimate_usd` | number | no | Estimated; document pricing source |
| `requested_by` | text | yes | FK |
| `reviewed_by` | text | no | FK |
| `reviewed_at` | timestamp | no | |
| `linked_entity_type` | text | no | e.g. `blog_post` |
| `linked_entity_id` | text | no | |
| `error_code` | text | no | |
| `created_at` | timestamp | yes | |
| `updated_at` | timestamp | yes | |
| `version` | integer | yes | |

### 4.17 `ConsentVersions`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `CONSENT_…` |
| `version` | text | yes | Human-readable unique version, e.g. `2026-12-v1` |
| `text` | text | yes | Exact text shown to the user |
| `effective_from` | timestamp | yes | |
| `active` | boolean | yes | Exactly one active version |
| `created_by` | text | yes | |
| `created_at` | timestamp | yes | |
| `archived_at` | timestamp | no | |

Changing consent text requires a new version; never edit an active version in place.

### 4.18 `Settings`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `SET_…` |
| `key` | text | yes | Logical unique key |
| `value_json` | json | yes | Validated per key |
| `description` | text | no | |
| `is_public` | boolean | yes | Public settings may be served to the site |
| `updated_by` | text | yes | |
| `updated_at` | timestamp | yes | |
| `version` | integer | yes | |

Never store secrets in Settings. Secrets belong in environment variables.

Suggested keys: business support phone/email/WhatsApp, notification recipients, response SLA minutes, feature flags, default SEO title templates, GSC property label, analytics IDs, AI enabled flag. All values are validated by a settings schema.

### 4.19 `Notifications`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `NOTIF_…` |
| `channel` | enum | yes | `email` / `in_app` / `whatsapp` |
| `recipient` | text | yes | Email/phone; restricted |
| `template` | text | yes | Template key |
| `subject` | text | no | |
| `payload_json` | json | yes | Rendered data; avoid unnecessary PII |
| `status` | enum | yes | Outbox state |
| `attempts` | integer | yes | |
| `last_error` | text | no | Redacted |
| `provider_message_id` | text | no | |
| `related_entity_type` | text | no | |
| `related_entity_id` | text | no | |
| `scheduled_for` | timestamp | yes | |
| `sent_at` | timestamp | no | |
| `created_at` | timestamp | yes | |
| `updated_at` | timestamp | yes | |
| `version` | integer | yes | |

### 4.20 `SubmissionKeys`

Idempotency keys for public forms and webhooks.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `SUB_…` |
| `key` | text | yes | Client-generated UUID; logical unique key |
| `scope` | text | yes | e.g. `lead`, `contact` |
| `lead_id` | text | no | Created/reused lead |
| `request_hash` | text | no | Hash of normalised payload |
| `created_at` | timestamp | yes | |
| `expires_at` | timestamp | yes | Cleanup target |

### 4.21 `AuditLogs`

Append-only. No update or delete UI. Restrict spreadsheet access.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `AUD_…` |
| `occurred_at` | timestamp | yes | |
| `actor_id` | text | no | `system` for cron |
| `actor_email` | text | no | Snapshot; PII |
| `actor_role` | text | no | |
| `action` | text | yes | e.g. `user.role_changed`, `lead.exported` |
| `entity_type` | text | no | |
| `entity_id` | text | no | |
| `summary` | text | yes | Human-readable, no secrets |
| `changes_json` | json | no | Redacted before/after |
| `outcome` | enum | yes | `success` / `failure` |
| `error_code` | text | no | |
| `request_id` | text | no | |
| `ip_hash` | text | no | |
| `user_agent` | text | no | Truncated |

Retention: at least 12 months, longer if legal/business requires. Archive older rows to Tigris and keep a searchable recent window in the sheet.

### 4.22 `SystemJobs`

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | text | yes | `JOB_…` |
| `job_type` | text | yes | `backup`, `notification_retry`, `reminder`, `gsc_sync` |
| `status` | enum | yes | |
| `started_at` | timestamp | yes | |
| `finished_at` | timestamp | no | |
| `summary` | text | no | |
| `details_json` | json | no | Counts, object keys, error context |
| `error_code` | text | no | |
| `created_at` | timestamp | yes | |

---

## 5. Relationships

```text
Users 1---* Leads (assigned_to)
Leads 1---* LeadActivities
Leads 1---0..1 Customers (lead_id)
Leads 1---* FollowUps
Leads 1---* Appointments
Customers 1---* FollowUps
Customers 1---* Appointments
Products *---1 Brands
Products *---1 Categories
PipelineStages 1---* Leads (stage_key)
Media 1---0..* Products / Brands / BlogPosts / Pages / Customers
AiJobs 1---0..1 BlogPosts (ai_job_id)
ConsentVersions 1---* Leads (consent_text_version)
```

There are no enforced foreign keys. Services validate references and report dangling data in a maintenance job.

---

## 6. Quotas, performance and concurrency

Official Google Sheets API limits (as published by Google; verify current values in Google Cloud Console before launch):

| Metric | Limit |
| --- | --- |
| Read requests | 300/minute/project; 60/minute/user/project |
| Write requests | 300/minute/project; 60/minute/user/project |
| Recommended payload | ≤ 2 MB per request |
| Request timeout | 180 seconds |
| Spreadsheet size | ~20 million cells / 100 MB |
| Cell content | 50,000 characters |

A service account is one user, so all application traffic shares the **60 reads/minute and 60 writes/minute** per-user limits. This is the single most important operational constraint.

### Required mitigations

1. **Cache public reads.** ISR/`use cache`; never read Sheets per visitor request.
2. **Batch.** Use `values.batchGet` and `values.batchUpdate`; avoid per-row reads.
3. **Keep admin caches short but non-zero.** 30–60 seconds for list data; invalidate locally after writes.
4. **Retry.** On `429`/`5xx`, use truncated exponential backoff with jitter and respect `Retry-After`.
5. **Write budget.** At most ~1 write/second sustained. If lead volume approaches this, add a write queue or migrate to a database.
6. **Archive.** Move old leads/activities/audit rows to archive sheets or Tigris on a schedule.
7. **Schedule backups off-peak.** Backups are read-heavy.
8. **Monitor.** Alert on 429s, latency, row counts and quota percentage.

### Concurrency and duplicate handling

- A single `batchUpdate` request is atomic. A sequence of read → validate → write requests is **not** transactional.
- Two simultaneous submissions for the same mobile can both pass a pre-check. Mitigations:
  - Best-effort duplicate check using a short-TTL mobile index.
  - Append a unique `submission_id` and `SubmissionKeys` record.
  - A reconciliation job flags conflicting duplicates (`duplicate_of`) for sales review.
  - The UI never reveals whether a mobile already exists.
- Updates use `version`. A write verifies the expected version; on mismatch, re-read and retry once. If still conflicting, report a conflict rather than overwrite.
- Row numbers are located by ID at write time. Before updating, the ID at the target row is verified; if it does not match, the row map is rebuilt.
- Manual edits and manual row insertions can invalidate assumptions. Only the app should edit production data.

### Formula injection

User-provided values (name, message, city) must be written with `RAW` input. The repository also rejects/neutralises values that begin with `=`, `+`, `-` or `@` where formula interpretation is possible. `USER_ENTERED` is never used for untrusted input.

---

## 7. Caching strategy by sheet

| Sheet | Public cache | Admin cache | Invalidation |
| --- | --- | --- | --- |
| Products, Brands, Categories, Locations, BlogPosts, Pages | Yes (`use cache`, 5–15 min) | 30–60 s after read | Content tag on publish |
| Settings (public keys), ConsentVersions | Yes (5 min) | 30–60 s | `content:settings` |
| Leads, Customers, FollowUps, Appointments | No | 15–30 s per process | Local invalidation after write |
| Users (auth) | No | ≤ 60 s per user | Increment session version / local invalidation |
| keywords, AiJobs, Notifications, AuditLogs | No | 30–60 s | Local invalidation |
| SystemJobs | No | No cache | — |

PII must never be placed in Next.js cache keys or cache tags.

---

## 8. Backup strategy

### Automated daily backup

- Cron calls `/api/cron/backup` with `CRON_SECRET`.
- For each worksheet, fetch all values with a batch read.
- Write JSONL and CSV files to the private Tigris bucket:
  `private/backups/sheets/YYYY/MM/DD/<sheet>.jsonl` and `.csv`
- Write a manifest with:
  - export timestamp,
  - spreadsheet ID (not secret),
  - schema version/hash,
  - row counts,
  - SHA-256 checksums.
- Record the run in `SystemJobs`.
- Retention: default 30 days; configurable up to 90 days. Google Drive version history is an additional recovery layer.

### Restore drill

1. Download the desired backup from the private bucket.
2. Validate the manifest and row counts.
3. Restore into a **new** staging spreadsheet.
4. Run schema validation and smoke tests.
5. Only after verification, update production environment to point at the restored spreadsheet, or copy restored rows back through the repository with audit logging.
6. Document the drill quarterly.

### What backups do not solve

- Google account loss (mitigate with Workspace ownership and recovery).
- Accidental edits between backups (mitigate with restricted access and app-only edits).
- Malicious tampering by a spreadsheet editor (Sheets is not tamper-proof; separate logs/Tigris copies help).

---

## 9. Retention guidance

These are defaults to confirm with legal counsel:

| Data | Default retention |
| --- | --- |
| Leads and consent evidence | 24 months from last contact, then archive/anonymise |
| Customers and purchase records | 8 years or as required by tax/warranty law |
| Lead activities | 24 months |
| Notifications | 90 days |
| AI jobs | 12 months |
| Audit logs | 12–24 months |
| Backups | 30–90 days |
| Application logs | 30–90 days |

Anonymisation must not destroy records needed for tax, warranty, dispute or legal obligations. Document any deletion request process.

---

## 10. Open sheet-level questions

1. Final pipeline stage list and labels.
2. Whether clinical notes live in this system at all, or only in a separate clinical record system.
3. Exact retention periods and deletion/anonymisation policy.
4. Whether audit logs remain in Sheets or move to an append-only external sink at launch.
5. Lead volume forecast, to decide when to introduce a write queue or migrate to PostgreSQL.
