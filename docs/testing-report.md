# HearLead AI — Testing Report

Last updated: 13 December 2026 (Prompt 11 final integration audit).

## Test layers

| Layer | Runner | Location |
| --- | --- | --- |
| Unit / service / schema | Vitest | `src/tests/*.test.ts` |
| API route handlers | Vitest with mocked services/principals | `src/tests/leads-route.test.ts`, `leads-admin-route.test.ts`, `upload-route.test.ts` |
| Google Sheets integration shape | Vitest with fake Sheets tables + header-contract tests | `sheets-schema.test.ts`, `table.test.ts`, `google-sheets-repository.test.ts`, service tests with injected tables |
| Tigris storage | Vitest with mocked S3 sender / signed-URL generation | `tigris-upload.test.ts`, `tigris-storage.test.ts`, `media-service.test.ts` |
| SEO / content workflow | Vitest | `seo-content.test.ts`, `catalog.test.ts` |
| Browser E2E | Playwright + production server | `e2e/callback-form.spec.ts` |

Run:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
```

## Required scenario coverage

| # | Scenario | Primary coverage |
| --- | --- | --- |
| 1 | Valid callback submission | `lead-service.test.ts`, `leads-route.test.ts`, Playwright valid-submit test |
| 2 | Invalid mobile number | `lead-schema`/`leads-route` tests, Playwright invalid-mobile test |
| 3 | No consent | Form/schema validation tests, Playwright empty-form test |
| 4 | Duplicate enquiry | `lead-service.test.ts` (idempotency + repeat-enquiry window), generic-success API behaviour |
| 5 | Google Sheets API unavailable | `security-production.test.ts` (submitLead propagates failure; no lead appended), API 503 mapping tests |
| 6 | Tigris upload fails | `security-production.test.ts` (no metadata written), `media-service.test.ts` cleanup-on-metadata-failure |
| 7 | Unauthorised admin access | `principal.test.ts`, `guards.test.ts`, Playwright unauthenticated `/admin` → `/login` test |
| 8 | Sales executive opens another's lead | `lead-admin.test.ts` scoping tests (assigned-only visibility, NotFound for out-of-scope) |
| 9 | Admin changes lead status | `lead-admin.test.ts`, `leads-admin-route.test.ts` PATCH tests |
| 10 | SEO manager publishes approved article | `seo-content.test.ts` blog workflow + publish-gate tests |
| 11 | Search Console integration fails | `security-production.test.ts` (GSC unavailable ≠ fabricated zeros; CRM still renders), analytics tests |
| 12 | Missing/empty data | Analytics empty-state metrics, `catalog.test.ts` fallbacks, dashboard empty states |

## Security-specific coverage

- Password hashing/verification, salt uniqueness, malformed hashes (`password.test.ts`).
- Session creation, tamper/wrong-secret/expiry/revocation rejection (`session.test.ts`, `principal.test.ts`).
- Login lockout + audit events, password-reset hash-only storage, single-use and expiry (`security-production.test.ts`).
- Same-origin CSRF checks and streamed body caps (`security-production.test.ts`).
- Role matrix and guards (`permissions.test.ts`, `guards.test.ts`).
- Log redaction including free-text emails/mobiles/bearer tokens (`redact.test.ts`).
- Upload MIME sniffing, folder/size policy, spoof rejection (`tigris-upload.test.ts`).
- Privacy anonymisation: PII scrubbed, follow-ups cancelled, consent withdrawn, audit without the mobile number (`security-production.test.ts`).
- Export authorisation and aggregate-only contents (`analytics.test.ts`, lead export tests).

## Results

Verified locally on the Prompt 11 release tree:

- `npm run lint` — passed (no errors or warnings).
- `npm run typecheck` — passed (`next typegen && tsc --noEmit`).
- `npm run test` — **34 files, 297 tests passed**, including `integration-journey.test.ts` (enquiry → notification dispatch → assignment → call → follow-up → appointment → conversion/customer against fake Sheets tables).
- `npm run build` — passed; 64 routes generated, including `/forgot-password`, `/reset-password`, `/admin/audit-logs`, `/admin/leads/[leadId]/privacy-export`, `/api/cron/notifications`, analytics/export, and the public/admin route tree.
- `npm run test:e2e` — **15 Playwright tests passed** against the production server (callback validation/submission, service-unavailable error, unauthenticated admin redirect, public-route smoke across 8 routes, mobile no-horizontal-overflow).

These results verify the codebase and a local production build. They do **not** by themselves prove an external production deployment; that requires the host/DNS/secrets/smoke checklist in [deployment.md](deployment.md) to be executed and observed in the real environment.

## Known test limitations

- Google Sheets, Tigris, Search Console, GA4, Turnstile, Resend, and OpenAI are exercised through fakes/mocks and contract tests; live-credential smoke tests must run in staging with real service accounts before launch.
- E2E runs against a local production server with mocked lead API responses for form behaviour; authenticated admin E2E requires seeded staging users/data and should be added to the staging checklist.
- Load/performance testing (Core Web Vitals budgets, quota soak) is an operator/hosting activity, not yet automated in this repository.
