# HearLead AI — Implementation Plan

**Status:** Proposed for approval  
**Last updated:** 12 December 2026  
**Companion docs:** [`architecture.md`](./architecture.md), [`google-sheets-schema.md`](./google-sheets-schema.md), [`security-rbac.md`](./security-rbac.md), [`operations.md`](./operations.md), [`environment.md`](./environment.md), [`seo-content.md`](./seo-content.md)

---

## 1. How this plan works

The build is split into sequential phases. Each phase ends at an **approval gate**: nothing in the next phase starts until the gate criteria are met and the owner has approved.

A phase is "done" only when:

- TypeScript (`tsc --noEmit`), ESLint and tests pass.
- Authorisation is enforced **server-side**, not only in the UI.
- Loading, empty, error and success states exist for every user-facing flow.
- PII and secret handling is reviewed.
- Documentation is updated.

Phases 1–3 must complete before any public launch. Phases 4–6 can overlap once the foundation is stable.

---

## 2. Phase overview

| Phase | Name | Outcome | Gate |
| --- | --- | --- | --- |
| 0 | Architecture & skeleton | Agreed design, project structure, docs, config contracts | **This document — awaiting approval** |
| 1 | Foundations | Env validation, Sheets client, auth, logging, errors, rate limit, health | Foundation gate |
| 2 | Public site & lead capture | Public pages, SEO metadata, callback form → Sheets, consent | Public gate |
| 3 | Admin core & CRM | Login, RBAC, leads, pipeline, follow-ups, appointments, customers | Admin gate |
| 4 | Content & SEO | Products, brands, categories, locations, blog, pages, media, keywords, GSC | Content gate |
| 5 | AI & analytics | AI assistant with review, analytics dashboards, exports | AI gate |
| 6 | Hardening & launch | Security review, backups, runbooks, load checks, indexing policy | Launch gate |

---

## 3. Phase 0 — Architecture & skeleton (current)

### Deliverables

- [x] Next.js 16 app scaffolded, TypeScript strict, Tailwind v4, shadcn/ui.
- [x] `docs/architecture.md` — system design, route map, caching, workflows, ADRs.
- [x] `docs/google-sheets-schema.md` — 22 worksheets, enums, quotas, backup/retention.
- [ ] `docs/implementation-plan.md` (this file).
- [ ] `docs/security-rbac.md`, `docs/operations.md`, `docs/environment.md`, `docs/seo-content.md`.
- [ ] `src/config/env.ts`, `src/config/permissions.ts`, `src/config/site.ts`, `src/types/domain.ts`.
- [ ] `.env.example`, README.

### Gate criteria

- Owner approves architecture, data schema, RBAC matrix and phase ordering.
- Open decisions in architecture §13 are at least assigned an owner (not necessarily resolved).

---

## 4. Phase 1 — Foundations

Build the shared plumbing every feature depends on. No user-facing features yet beyond a health check.

### Tasks

1. **Environment** — `src/config/env.ts` with Zod schema, server/client split, fail-fast on boot.
2. **Logging** — `src/lib/logging` structured JSON logger with request IDs and PII redaction.
3. **Errors** — `src/lib/errors` `AppError` hierarchy and mapping to API/action responses.
4. **Google auth** — `src/lib/google` shared JWT service-account client (single instance, reused).
5. **Sheets layer** — `src/lib/sheets`:
   - schema/header validation,
   - typed repository helpers (batchGet/batchUpdate/append),
   - `RAW`/`UNFORMATTED_VALUE` conventions,
   - optimistic concurrency with `version`,
   - retry with exponential backoff + jitter on 429/5xx,
   - short-TTL cache.
6. **Bootstrap script** — `scripts/` create/verify worksheets and headers.
7. **Rate limiter** — `src/lib/rate-limit` abstraction with in-memory default.
8. **Auth primitives** — password hashing (scrypt), signed session token, permission matrix.
9. **Health** — `GET /api/health` (no secrets, no PII).
10. **Tests** — unit tests for env, sheets mapping, concurrency retry, rate limiter.

### Gate criteria

- Boot fails clearly with a helpful message when env or headers are wrong.
- A round-trip write/read through the repository passes in a staging spreadsheet.
- Rate limiter and logger covered by tests.

---

## 5. Phase 2 — Public site & lead capture

### Tasks

1. Public layout, header/footer, design tokens, brand constants.
2. SEO plumbing: `sitemap.ts`, `robots.ts`, metadata helpers, JSON-LD.
3. Public pages (content initially seeded):
   - home, `/hearing-aids`, product detail, brands, types, prices,
   - `/book-callback`, about, contact, legal pages, thank-you.
4. `POST /api/leads`:
   - origin + body size + honeypot + minimum completion time,
   - optional Turnstile,
   - Zod validation, Indian mobile normalisation, explicit consent,
   - idempotency via `SubmissionKeys`,
   - duplicate window handling (generic response),
   - notification outbox write,
   - fail-loud on Sheets unavailability.
5. Caching: `use cache` + `cacheLife` + `cacheTag` for public queries.
6. Accessibility and responsive checks; loading/empty/error states.
7. Tests: schema, duplicate/idempotency, API contract, form E2E.

### Gate criteria

- Submit flow writes exactly one lead per submission_id even under retry.
- No lead enumeration in responses.
- Lighthouse/axe pass thresholds agreed by owner.
- Indexing gated by `NEXT_PUBLIC_ALLOW_INDEXING`.

---

## 6. Phase 3 — Admin core & CRM

### Tasks

1. Session-based login (no public registration), lockout, audit.
2. Protected admin layout, server-side `requirePermission`, `instant = false` on session boundary.
3. Users management (invite, role, suspend, password reset, session revoke).
4. Leads: list/search/filter/pagination, detail, activity log, assignment, conversion.
5. Pipeline: stages, kanban/list, status transitions.
6. Follow-ups: queue, calendar, reminders (outbox + cron).
7. Appointments: scheduling, statuses, reminders.
8. Customers: list, detail, history.
9. Audit log viewer (read-only).
10. Tests: RBAC enforcement per action, status-transition rules, data-scoping.

### Gate criteria

- Every mutation re-checks permission server-side; a UI-hidden action still fails at the service layer for unauthorised users.
- Sales executive sees only assigned data; managers see team data.
- Status transitions and conversions audited.

---

## 7. Phase 4 — Content & SEO

### Tasks

1. Products, brands, categories CRUD with verification status and publish gate.
2. Locations: state/city pages with verified-service requirement and reviewer sign-off.
3. Blog & pages: draft → in_review → approved → published → archived workflow.
4. Media library: Tigris presigned uploads, public/private visibility, metadata.
5. Keywords inventory and SEO metadata overrides.
6. Google Search Console read-only integration with caching.
7. `revalidateTag` wiring on publish/unpublish.
8. Tests: publish gates, reviewer requirement, slug uniqueness (logical), revalidation.

### Gate criteria

- No content can publish without required reviewer approval.
- AI-assisted drafts (`ai_assisted = TRUE`) cannot bypass review.
- Location pages require verified service + sign-off.

---

## 8. Phase 5 — AI & analytics

### Tasks

1. AI provider interface + OpenAI implementation; structured output validated by Zod.
2. AI job recording (model, tokens, cost estimate), per-user quota and budget.
3. Banned-claim lint (prices, certifications, phone numbers, medical claims).
4. Analytics dashboards (Recharts) over leads/pipeline/follow-ups.
5. CSV exports with permission checks and audit.
6. Tests: output validation, quota enforcement, PII exclusion from prompts.

### Gate criteria

- No customer PII leaves to the AI provider.
- Generated content always lands as an unapproved draft.
- Costs and quotas observable.

---

## 9. Phase 6 — Hardening & launch

### Tasks

1. Security review: headers, CSRF/origin checks, rate limits, secret handling, dependency audit.
2. Backup + restore drill verified end to end.
3. Operational runbooks and alerting (quota, 429, failed jobs, dead notifications).
4. Load sanity check against Sheets quotas.
5. Indexing policy: confirm `NEXT_PUBLIC_ALLOW_INDEXING` and sitemap.
6. Final documentation pass.

### Gate criteria

- Restore drill succeeds from a backup.
- Runbooks reviewed by owner.
- Sign-off to enable indexing.

---

## 10. Testing strategy

| Level | Tool | Scope |
| --- | --- | --- |
| Unit | Vitest | Schemas, normalisation, permissions, mappers, retry/backoff |
| Component | Testing Library | Forms, tables, permission-aware UI |
| Integration | Vitest + staging Sheets | Repository round-trips, concurrency, duplicate/idempotency |
| E2E | Playwright | Lead capture, login, lead lifecycle, publish workflow |

Definition of done includes tests for new behaviour and no secrets/PII in fixtures.

---

## 11. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Sheets quota exhaustion | Lead capture failure | Cache, batch, outbox, quota alerts |
| Sheets non-transactional writes | Duplicate/conflicting records | Idempotency keys, version checks, retry-once, archive strategy |
| Single-instance assumptions | Scaling limits | Documented migration path to Redis + Postgres |
| AI unsafe claims | Legal/brand risk | Human review gate, banned-claim lint, no auto-publish |
| Unverified location coverage | SEO/legal risk | Verified-service requirement for location pages |
| PII leakage | Compliance/legal | Server-only boundaries, redaction, audit |

---

## 12. Immediate next step after approval

Begin **Phase 1** (Foundations): implement `env.ts`, logging, errors, the Google auth client and the Sheets repository layer with header validation and retry, then wire a working `/api/health`. Await the owner's go-ahead before Phase 2.
