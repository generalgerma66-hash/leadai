# HearLead AI — Final Architecture

**Status:** Implemented architecture (Prompt 11 integration audit). This document supersedes the proposed-phase descriptions in older design docs where they conflict.

## 1. System overview

HearLead AI is a Next.js 16 App Router application with React Server Components, Cache Components/PPR, Server Actions, and route handlers. Google Sheets is the operation store for Phase 1; Tigris (S3-compatible) stores media bytes; Google Search Console and GA4 are optional read-only reporting integrations; OpenAI is optional and guarded behind human review.

```text
Browser
  ├─ Public site (RSC, static/PPR shells, SEO metadata/JSON-LD, sitemap/robots)
  │    └─ Callback form ──POST /api/leads──► lead service ──► Sheets (Leads, Consent_Logs,
  │                                                              SubmissionKeys, Followups,
  │                                                              Lead_Activities, Notifications)
  └─ Admin (session cookie, RBAC + row scope on every action/service)
       ├─ CRM: leads, pipeline, follow-ups, appointments, dashboard, analytics
       ├─ Content: products, blog CMS, locations, media uploads
       ├─ SEO: keywords, redirects, Search Console, GA4 (analytics), sitemap
       ├─ AI: lead scoring/summaries/drafts, keyword assistant, content studio (pending review)
       └─ Privacy/audit: consent history, access export, anonymising deletion, Audit_Logs

Server integrations
  ├─ Google Sheets API (service account JWT; RAW writes, UNFORMATTED_VALUE reads, TTL caches)
  ├─ Tigris S3 (public prefixes + signed private downloads; backups/ prefix for exports)
  ├─ Search Console Search Analytics API (aggregate, lag-aware, cached)
  ├─ GA4 Data API v1beta (sessions by channel/source; separate from GSC/CRM)
  ├─ Resend HTTP API (password-reset + notification dispatch when configured)
  └─ OpenAI structured outputs (Zod-validated, redacted inputs, usage-tracked)
```

## 2. Layering

| Layer | Location | Responsibility |
| --- | --- | --- |
| Routes/pages | `src/app/**` | Rendering, metadata, loading/error boundaries, route handlers |
| Features | `src/features/*` | Domain schemas, services, Server Actions; permission + scope enforcement |
| Repositories | `src/lib/google-sheets/*`, `src/lib/sheets/*` | Typed worksheet access over the canonical header contract |
| Integrations | `src/lib/google/*`, `src/lib/tigris/*`, `src/lib/email/*`, `src/lib/ai/*` | Google, S3, mail, and AI clients with validation/error mapping |
| Security | `src/lib/auth/*`, `src/lib/audit/*`, `src/lib/security/*`, `src/lib/rate-limit/*`, `src/lib/logging/*` | Sessions, scrypt passwords, reset tokens, audit trail, CSRF/body limits, redacted logging |
| Config | `src/config/env.ts`, `permissions.ts`, `admin-nav.ts` | Validated env, RBAC matrix, navigation |

Server-only modules use `import "server-only"`. Secrets are read only through `src/config/env.ts` on the server; the browser receives only `NEXT_PUBLIC_*` values (app name/URL, indexing flag, Turnstile site key, site-verification token).

## 3. Module map

| Module | Entry points | Storage / integrations |
| --- | --- | --- |
| Public site & SEO | `(public)` pages, `sitemap.ts`, `robots.ts`, `[...path]` redirect catch-all | Published catalogue/blog/locations via services; static seed fallback when Sheets is unavailable |
| Enquiry capture | `POST /api/leads`, callback form | Leads, SubmissionKeys, Consent_Logs, Followups (callback task), Lead_Activities, Notifications outbox |
| Notification dispatch | `POST /api/cron/notifications` (Bearer `CRON_SECRET`) | Notifications worksheet → Resend |
| CRM | Leads, pipeline, follow-ups, appointments pages/actions/APIs | Leads, Lead_Activities, Followups, Appointments, Customers (created on conversion) |
| Catalogue | Products admin, public product/brand/category pages | Products, Brands, Categories, Media (Tigris keys) |
| Blog CMS | Blog admin + public `/blog` | Blog_Posts; Draft → In review → Approved → Published; health/AI posts need recorded review |
| Locations | Location admin + `/hearing-aids-in/[state]/[city]` | Locations; publish gate: serviceable + substantive + reviewed + SEO fields |
| SEO/GSC | Keywords, redirects, SEO overview, analytics | SEO_Keywords, Redirects worksheet (catch-all resolver), Search Console API |
| GA4 analytics | Analytics dashboard/export | GA4 Data API (optional), kept separate from GSC/CRM |
| AI | AI approvals, lead panel, keyword assistant, content studio | AiJobs pending-review queue; Zod-validated structured outputs; no auto-publish/contact |
| Analytics | `/admin/analytics`, export route | Server aggregation over CRM rows + GA4/GSC; CSV/XLSX aggregate exports |
| Privacy | Lead detail consent card, privacy-export route | Consent_Logs, lead anonymisation, Audit_Logs |
| Audit | `/admin/audit-logs` | Audit_Logs (super-admin `audit:read`) |

## 4. Data flows

### Customer journey

```text
Organic landing page → product/guide → callback form (consent + validated mobile)
→ POST /api/leads (origin, rate limits, honeypot/min-time, optional Turnstile)
→ submitLead: idempotency key → duplicate window check → Lead + Consent_Log
               + callback Followup + Activity + Notification(outbox)
→ cron dispatcher → Resend email to sales (lead ID only, no mobile in email)
→ manager assigns salesperson → executive records call (status contacted)
→ follow-up scheduled → demo appointment booked → conversion
→ Customer row created/linked (customer_id on lead) → analytics include the outcome
```

### Admin journey

```text
Login (rate-limited, lockout, audit) → session cookie (HttpOnly, Secure in prod, TTL)
→ dashboard counters from scoped CRM rows → leads list/detail (scope-filtered)
→ assign / activity / status / follow-up / appointment actions (permission-checked)
→ reports: analytics dashboard + authorised aggregate CSV/XLSX export (audited)
```

## 5. Storage contracts

- **Google Sheets:** `src/lib/sheets/worksheets.json` is the machine-readable header contract (26 worksheets including `PasswordResetTokens` and `Redirects`). Reads use `UNFORMATTED_VALUE`; writes use `RAW`. Optimistic `version` where present. See [google-sheets-schema.md](google-sheets-schema.md).
- **Tigris:** metadata in `Media`; random ULID keys; folder/type/size policies with magic-byte sniffing; public prefixes world-readable by policy, `documents/` and `backups/` private (signed URLs / operator access only). See [storage-tigris.md](storage-tigris.md).
- **In-process state:** rate-limit buckets, session denylist, TTL caches, and GSC/GA4 caches are per-instance. Horizontal scaling requires shared stores behind the existing interfaces.

## 6. Rendering, caching, and performance

- Public marketing/catalogue pages are static/PPR shells where possible; Sheets-backed reads are cached at the repository layer with short TTLs to protect the service-account quota.
- Blog/product/location/sitemap reads expose only published/active or gate-passing rows at the service boundary (`tryLoadCatalog` public filter; `listPublishedLocations`; CMS published reader).
- Admin pages are dynamic (`instant = false`) and never shared-cached; analytics aggregations use a short in-process cache keyed by scope + filters.
- Product imagery uses `next/image` with explicit sizes and the Tigris remote pattern; charts (Recharts) load only in admin client components.

## 7. Security model

See [security-rbac.md](security-rbac.md), [security-audit.md](security-audit.md), and [security-checklist.md](security-checklist.md). Core invariants: server-side permission + row-scope checks on every protected operation; signed HttpOnly sessions with version revocation; scrypt passwords; hashed single-use reset tokens; same-origin checks and streamed body caps on authenticated mutations; security headers/CSP; redacted logs; aggregate-only exports.

## 8. Failure behaviour

- Sheets unavailable: lead capture fails loudly with a safe 503 (no silent drop, no fake success); public catalogue falls back to seed content or an explicit unavailable message; analytics show source-unavailable states instead of zeros where a dataset could not be read.
- Search Console/GA4 unavailable or unconfigured: organic cards show the configuration/availability state; CRM metrics still render.
- Tigris failure: uploads fail before metadata is persisted; metadata failure after storage triggers object cleanup.
- AI unavailable/invalid: jobs fail closed or fall back to deterministic templates where implemented; nothing auto-publishes.
