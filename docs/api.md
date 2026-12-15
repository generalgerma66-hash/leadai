# HearLead AI — API Documentation

Base URL is the deployed origin. All JSON responses use `{ ok, ... }` envelopes on route handlers. Errors never expose secrets, stack traces, or raw provider payloads.

## Public APIs

### `POST /api/leads` — callback enquiry (public)

- Auth: none. Origin-checked (same host or configured `APP_URL`), body capped at 16KB streamed.
- Rate limits: per IP (`LEAD_RATE_LIMIT_PER_HOUR`), per normalised mobile (3/hour). Honeypot + minimum completion time return generic success for bots. Turnstile verified when `FEATURE_TURNSTILE=true`.
- Body (JSON or form-encoded): `name`, `mobile` (Indian number normalised to 10 digits `[6-9]…`), `consent: true` (required), optional `message`, `city`, `state`, `landingPage`, `submissionId` (UUID, idempotency), `elapsedMs`, `turnstileToken`, `utmSource/utmMedium/utmCampaign/utmTerm/utmContent`.
- Responses: `200 {ok:true,message}` generic success (including duplicates — no lead enumeration); `400` field errors; `403` bad origin; `429` rate limited (`Retry-After`); `503` Sheets/config unavailable.
- Side effects: Lead + SubmissionKey + Consent_Log (version/timestamp) + callback Followup + Activity + Notification outbox row (sales recipients from `NOTIFY_TO_SALES`). No OTP is collected or sent.

### `GET /api/health`

- `200 {status:"ok", uptimeSeconds, timestamp, checks:{env:"ok"}}`; add `?deep=1` for a Sheets reachability check (503 `degraded` on failure). Never returns secrets or IDs.

## Authenticated lead APIs (session cookie required)

All require a valid `hl_session` cookie and apply role permissions + row scope server-side. Mutations also require same-origin (`Origin` matching host/`APP_URL`) and send `Content-Type: application/json` with a ≤16KB streamed body.

| Endpoint | Method | Permission | Notes |
| --- | --- | --- | --- |
| `/api/leads` | GET | `leads:read` | Paginated, scoped list. Query: `page,pageSize,status,stageKey,priority,assignedTo,source,state,city,dateFrom,dateTo,q` (Zod-validated). |
| `/api/leads/[id]` | GET | `leads:read` + scope | Lead details, activities, consent logs, follow-ups, appointments. Out-of-scope → 404. |
| `/api/leads/[id]` | PATCH | `leads:write` (+`leads:assign` to reassign, `leads:convert` to convert) | Optimistic `expectedVersion` supported. Conversion creates/links a Customer row. Consent withdrawal via `withdrawConsent:true`. |
| `/api/leads/[id]/activities` | POST | `leads:write` + scope | Records call/note/etc. Contact-like activity on a fresh lead moves it to `contacted`. |
| `/admin/leads/export` | GET | `leads:export` + scope | CSV download of scoped leads matching filters (formula-prefix escaped). |
| `/admin/leads/[leadId]/privacy-export` | GET | `privacy:manage` + `leads:read` + scope | JSON access export for a data-principal request; audited; `Cache-Control: no-store`. |

## Media APIs (session required)

| Endpoint | Method | Permission | Notes |
| --- | --- | --- | --- |
| `/api/upload` | POST | `media:write`, same-origin | Multipart `file` + `folder` (`products|brands|blogs|brochures|documents`). Streamed hard cap (15MB file + overhead). Magic-byte MIME validation; random ULID keys. Rate-limited per user. |
| `/api/upload/[key]` | GET | `media:read` | Public URL for public assets; 5-minute signed URL for private documents. |
| `/api/upload/[key]` | DELETE | `media:write`, same-origin | Deletes the Tigris object (best-effort) and archives metadata; audited. |

## Analytics exports (session required)

| Endpoint | Method | Permission | Notes |
| --- | --- | --- | --- |
| `/admin/analytics/export?format=csv` | GET | `analytics:export` | Aggregate CSV sections (summary, trend, geography, products, salespeople, lost reasons, GSC top lists). No customer names/mobiles/lead IDs. Audited. |
| `/admin/analytics/export?format=xlsx` | GET | `analytics:export` | Multi-sheet workbook (Summary, Daily trend, Geography, Products, Salespeople, Organic). Audited. |

Filters (`range,startDate,endDate,state,city,product,source,salesperson`) match the dashboard. GA4/GSC sections remain property-level; CRM filters do not alter GA4/GSC totals.

## Scheduler API

### `POST /api/cron/notifications`

- Auth: `Authorization: Bearer $CRON_SECRET` (constant-time compared). Rate-limited. Configure the host scheduler every few minutes.
- Query: `?limit=1..100` (default 25).
- Behaviour: sends due pending/failed email outbox rows via Resend; marks `sent`/`failed` (backoff)/`dead` (after 3 attempts). Response is counts only.
- Without Resend configured, deliveries fail honestly and retry/dead-letter per policy; lead capture itself is unaffected.

## Server Actions (typed admin RPC)

The admin UI primarily uses Server Actions rather than REST. Each action loads the session server-side and re-checks permissions/scope in the domain service:

- Auth: `loginAction`, `logoutAction` (revokes token), `forgotPasswordAction`, `resetPasswordAction`, `issuePasswordResetLinkAction`.
- Leads: assign, status, details/correction, note, call, withdraw consent, privacy deletion/anonymisation, stage move, schedule follow-up.
- Follow-ups/appointments: create/update/complete/cancel/reschedule flows with scoped reads.
- Catalogue/content: product create/update/archive; blog create/update/submit/approve/request-changes/publish/unpublish/archive + AI draft generation; location create/update/submit/approve/publish/unpublish/archive.
- SEO/analytics: keyword CRUD + GSC metric sync + AI keyword assistant; redirect CRUD; SEO snapshot/status actions; analytics dashboard reads.
- Users: create/update (password rotation increments `session_version`).

Server Actions additionally benefit from Next.js origin/host checks; route-handler mutations enforce the same-origin helper explicitly.

## External integration endpoints (server-to-provider)

| Provider | Use | Auth/config |
| --- | --- | --- |
| Google Sheets API v4 | All worksheet reads/writes | Service-account JWT (`GOOGLE_SERVICE_ACCOUNT_EMAIL`/`GOOGLE_PRIVATE_KEY`), spreadsheet shared Editor-only with that account |
| Search Console Search Analytics API | Aggregate clicks/impressions/CTR/position, top queries/pages | `GSC_PROPERTY` + enabled flag; service account read-only on property; lag-aware ranges |
| GA4 Data API v1beta | Sessions by channel/source | `GA4_PROPERTY_ID` + enabled flag; service account Viewer on property |
| Tigris S3 | Media bytes, signed private downloads, backup objects | Bucket-scoped keys; public prefixes only for anonymous GET |
| Resend | Password-reset and lead-notification email | `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, `EMAIL_FROM` |
| OpenAI | Structured AI drafts/scores (human-reviewed) | `FEATURE_AI` + `OPENAI_API_KEY`; usage/quota tracked in `AiJobs` |
| Cloudflare Turnstile | Bot check on public form | `FEATURE_TURNSTILE` + site/secret keys |
