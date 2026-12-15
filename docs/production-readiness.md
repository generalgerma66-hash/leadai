# HearLead AI — Production Readiness Checklist

Go/no-go gates for launch. **Code-verified** items pass locally/CI; **operator** items must be executed against the real staging/production environment. Do not announce production success until every operator gate has been observed on the deployed URL.

## A. Code and automated verification

- [x] `npm run lint` passes with no errors/warnings.
- [x] `npm run typecheck` passes.
- [x] Full Vitest suite passes (unit, service integration with fake Sheets, API route, auth/RBAC, SEO, analytics, privacy, Tigris fakes).
- [x] `npm run build` passes; all public/admin/API routes generate.
- [x] Playwright E2E passes against the production server (callback validation/submission, service-unavailable error, unauthenticated admin redirect, public-route smoke, mobile overflow).

## B. Environment and secrets (operator)

- [ ] Production env loaded from the host secret manager; `.env.local` is not committed.
- [ ] `NODE_ENV=production`; `APP_URL` and `NEXT_PUBLIC_APP_URL` are the exact HTTPS origin; no placeholder secrets (production validation enforces this).
- [ ] `SESSION_SECRET` (32+ random chars) and `CRON_SECRET` (16+) set; rotation plan documented.
- [ ] Google service-account key restricted to the app; Sheets/GSC/GA4 APIs enabled only as needed.
- [ ] Tigris keys scoped to the app bucket; Resend/Turnstile/OpenAI keys present only if those features are enabled.

## C. Google Sheets (operator)

- [ ] Production spreadsheet created; shared **Editor** only with the service account; never public.
- [ ] `node scripts/verify-sheets.mjs --create` run once, then `npm run sheets:verify` clean in release checks (26 worksheets incl. `PasswordResetTokens`, `Redirects`, `SEO_Keywords`).
- [ ] First super-admin created via `npm run admin:create`; temporary password stored in a password manager and rotated via reset flow.
- [ ] Header row protected; manual edits only via app or a re-verified script run.

## D. Tigris, domain, and TLS (operator)

- [ ] Bucket policies verified: anonymous GET only on `products/ brands/ blogs/ brochures/`; `documents/` and `backups/` private.
- [ ] Public image upload + private PDF signed-download smoke tests pass in staging.
- [ ] DNS points to the host; TLS valid and auto-renewing; HTTP→HTTPS redirect; HSTS confirmed at the edge/app.
- [ ] `NEXT_PUBLIC_ALLOW_INDEXING` set intentionally for launch; admin routes remain `noindex`.

## E. Integrations (enable only what is verified)

- [ ] Search Console: service account read-only on the property; keyword sync + SEO overview show real aggregate data or an honest unavailable state.
- [ ] GA4: numeric property ID set; service account Viewer; analytics shows sessions separately from GSC/CRM.
- [ ] Resend: sending domain verified; password-reset email and a test lead notification delivered end-to-end (cron route smoke-tested with `CRON_SECRET`).
- [ ] Turnstile: site/secret keys set; callback form challenge passes for a human and blocks obvious bots.
- [ ] OpenAI (if enabled): key, model, quota/budget reviewed; AI drafts land in pending review, never auto-publish.

## F. End-to-end smoke on staging (operator + automated equivalents exist)

- [ ] Visitor: organic landing page → guide/product → callback form (valid, invalid mobile, no consent, duplicate) → exactly one lead in Sheets with consent version/timestamp, callback follow-up, and notification sent.
- [ ] Sales: manager assigns → executive sees only assigned work → call recorded → follow-up scheduled → demo appointment booked → conversion creates/links a customer.
- [ ] Content/SEO: editor draft → reviewer approval → SEO manager publish → public blog/sitemap reflect it; draft/unpublished products/locations are not publicly reachable.
- [ ] Admin: login/lockout/logout, role-denied pages redirect, executive cannot open another's lead, exports download only for authorised roles and contain no customer mobiles in analytics exports.
- [ ] Failure drills: Sheets/GSC/Tigris outage simulations show safe errors/unavailable states (never fake success or invented metrics).

## G. Backup, monitoring, and rollback (operator)

- [ ] `npm run backup:sheets` scheduled daily; first `backups/<timestamp>/sheets.json.gz` object verified private; restore drill into staging recorded.
- [ ] Log shipping + alerts configured (5xx, lead-write failures, Sheets 429s, login lockouts, dead notifications, backup failures); audit-log review owner named.
- [ ] Rollback artifact/env pair retained; rollback + smoke re-verified after any incident drill.
- [ ] Retention review cadence scheduled (24-month enquiry review, consent/audit minimisation, backup rotation) with an owner.

## H. Incomplete / known limitations (accept or schedule)

- Brand/category **CRUD admin UI** is not built (rows are managed via Sheets/scripts; product form reads them). Public brand pages fall back to curated static content when the sheet is empty.
- **Customer management UI** beyond conversion-created records (no customers list/detail pages); conversions create the record, follow-up of customers uses leads/appointments.
- **Static Pages CMS admin** and **Settings UI** are not built; legal/public pages are code-rendered and configuration is env-driven.
- **Notification dispatcher** now exists for the lead outbox, but reminder/backup/GSC-sync schedulers are external scripts/cron endpoints to schedule, not background jobs.
- **Audit log viewer** exists at `/admin/audit-logs` (super-admin). **Media library page** is represented by upload controls in content forms, not a standalone gallery.
- **Multi-instance scaling** requires shared rate-limit/session/cache stores.
- **Automated retention purge** is not implemented; privacy operations are manual-but-audited until volume justifies a job.

## Sign-off

| Gate | Owner | Date | Evidence |
| --- | --- | --- | --- |
| Automated verification (lint/typecheck/tests/build/E2E) | Engineering | | CI run link / local output |
| Staging smoke (customer + admin journeys) | | | Staging URL + lead IDs (redacted) |
| Backup restore drill | | | Backup key + drill note |
| Privacy/legal review (DPDP phase plan, retention, processors) | | | Named approver |
| Launch decision (indexing on/off, feature flags) | | | |
