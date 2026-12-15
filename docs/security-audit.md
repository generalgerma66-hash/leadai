# HearLead AI — Security Audit Report

**Scope:** Entire `src/` application, scripts, config, and deployment docs. **Method:** source review of auth/RBAC, route handlers, Server Actions/services, upload path, logging, env handling, and public rendering; automated lint/typecheck/unit/API/E2E/build verification. No live production environment was available to penetration-test, so findings below are code-level with residual operator checks called out.

## Executive summary

No hard-coded admin credentials, plaintext passwords, client-exposed server secrets, or OTP flows were found. Authentication, RBAC/scoping, validation, rate limiting, audit logging, and upload controls are enforced server-side. Prompt 11 fixed the defects listed below; remaining risks are deployment-topology items (single-instance state, external scheduler/secret operations, live credential smoke tests).

## Findings fixed in Prompt 11

| ID | Severity | Finding | Fix |
| --- | --- | --- | --- |
| F1 | High | Public catalogue service returned any non-deleted row, so draft/inactive products, brands, categories, and pages could be publicly reachable by slug. | `tryLoadCatalog` now exposes only `published`/`active` rows. Draft products return not-found publicly. |
| F2 | High | Homepage listed locations directly from the generic catalogue (bypassing the published-location gate) and linked to the legacy `/locations/...` route; homepage articles ignored the blog CMS. | Homepage now uses `listPublishedLocations()` + canonical `/hearing-aids-in/...` links and `loadPublishedBlogPosts()` (with seed fallback). |
| F3 | High | Lead notifications were only queued in the outbox; nothing ever sent them, so “admin notification” silently never happened. | Added a real dispatcher (`processPendingNotifications`) + `POST /api/cron/notifications` (Bearer `CRON_SECRET`, constant-time compare, rate-limited, retry/backoff/dead-letter). |
| F4 | Medium | Converting a lead changed its status but never created the promised Customer record. | Conversion now creates a linked `Customers` row (idempotent via `customer_id`) before the lead update is applied. |
| F5 | Medium | Audit events were recorded but had no viewer, despite the `audit:read` permission. | Added `/admin/audit-logs` (super-admin) with action/entity/outcome filters. |
| F6 | Medium | No public error boundary for the public/auth segments (only admin had one). | Added `(public)/error.tsx` and `(public)/loading.tsx` skeletons. |
| F7 | Low | Logger read `process.env.LOG_LEVEL` directly, violating the “env only via config” invariant. | Logger now resolves level via `tryGetServerEnv()` (SSR) / info default (browser). |
| F8 | Low | Unused `date-fns` dependency. | Removed via `npm uninstall date-fns`. |

Previously fixed in Prompt 10 and re-verified here: security headers/CSP, same-origin checks + streamed body caps on authenticated mutations, logout token revocation, dummy-hash login timing, 12-char passwords, hashed single-use reset tokens, audit hooks, JSON-LD escaping, log redaction, and production env placeholder/HTTPS validation.

## Verified controls

- **Secrets:** all server secrets flow through `src/config/env.ts`; `NEXT_PUBLIC_*` contains only name/URL/indexing flag/Turnstile site key/site-verification. No `sk-…`, private keys, passwords, or tokens in source (tests use obvious fakes). Scripts read env files at runtime and never embed credentials.
- **Authorization:** every protected page/action/route checks session + permission; scoped resources filter rows in services. Sales executives only see assigned leads/follow-ups/appointments; out-of-scope detail reads return 404.
- **Validation:** Zod at boundaries (forms, actions, APIs, query params, env, AI structured output, upload policy). Unknown/invalid shapes fail closed with safe client messages.
- **Uploads:** folder allow-list, per-folder size/type policy, magic-byte sniffing, random ULID keys, streamed total-size cap, orphan cleanup on metadata failure, signed-only private downloads.
- **Privacy:** consent version/timestamp stored per lead; withdrawal and anonymising deletion are audited; exports are aggregate-only for analytics and permission-gated for lead CSV/access JSON.
- **Errors/logs:** unknown 5xx collapse to generic messages; logs are structured JSON with redaction (keys + free-text emails/mobiles/bearer tokens) and truncation.

## Residual risks / operator actions

1. **Single-instance state:** rate-limit buckets, session denylist, and TTL caches are in-memory. Scale-out requires Redis/shared stores; until then run one instance and restart-aware expectations.
2. **Sheets as system of record:** quota ceilings and lack of transactions/unique constraints; keep daily backups (`scripts/backup-sheets.mjs`), verify headers in CI, and plan PostgreSQL before sustained volume.
3. **Scheduler:** configure `POST /api/cron/notifications` externally; no in-process cron exists. Notification email requires Resend configuration.
4. **Live-credential smoke tests** (Sheets sharing, GSC/GA4 property access, Tigris policies, Resend domain, Turnstile keys, OpenAI key) must be run in staging with real accounts before launch; automated tests use fakes by design.
5. **CSP without nonces** retains `unsafe-inline` where the framework requires it; keep third-party scripts allow-listed and review new tags.
6. **Retention automation** is policy + privacy operations, not a purge job; run the documented review cadence.

## Verification (Prompt 11)

- `npm run lint` — pass
- `npm run typecheck` — pass
- `npm run test` — 297 tests passed (34 files)
- `npm run build` — passed (64 routes)
- `npm run test:e2e` — 15 Playwright tests passed

No critical or high-severity code defects remain open from this audit; the items above are deployment/operations gates, recorded in the production-readiness checklist.
