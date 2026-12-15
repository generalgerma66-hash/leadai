# HearLead AI — System Architecture

**Owner:** HearLead AI  
**Status:** Proposed for approval  
**Last updated:** 12 December 2026  
**Target:** Pan-India hearing-aid customer acquisition, lead management and content operations

---

## 1. Product summary

HearLead AI is a production-oriented web platform with two faces:

1. **Public, SEO-first website** — helps people researching hearing aids find useful, factual content and submit a voluntary callback request.
2. **Private admin application** — lets authorised staff manage leads, sales follow-up, appointments, customers, products, content, SEO and reporting.

The only acquisition channel is organic Google Search. The platform does **not** identify anonymous searchers, scrape phone numbers, buy lead lists, or require OTP verification. Every enquiry is a voluntary submission of name, mobile number and explicit callback consent.

### In scope

- Public content pages, product catalogue, brand/category pages, pricing guidance, location pages, blog and CMS.
- Callback lead capture with server-side validation, consent evidence, duplicate checks and anti-spam.
- Role-based admin application for sales, content, SEO, review and administration.
- CRM: leads, customers, pipeline, follow-ups, appointments, activity history.
- Internal analytics and CSV exports.
- Keyword management, Google Search Console read-only integration and AI-assisted content workflows with mandatory human review.
- Audit logging, structured logging, rate limiting, backups and operational runbooks.

### Explicit non-goals and prohibited practices

- No OTP in the enquiry workflow.
- No scraping, purchased lists, data brokers, or attempts to de-anonymise Google users.
- No fake reviews, ratings, testimonials, addresses, certifications, medical claims, prices or product specifications.
- No automatic publication of AI-generated content. A human reviewer must approve medical/commercial claims.
- No online payments, checkout, stock management or medical diagnosis in this phase.
- No claim that Google Sheets provides ACID transactions, unique constraints or relational integrity.

---

## 2. Stack

| Layer | Choice | Installed version |
| --- | --- | --- |
| Framework | Next.js App Router, React Server Components | 16.5.1 |
| UI runtime | React | 19.3.1 |
| Language | TypeScript, strict mode | 5.x |
| Styling | Tailwind CSS v4 | 4.3.3 |
| Components | shadcn/ui, Radix base, Nova preset | CLI 4.24.1 |
| Validation | Zod | 4.6.7 |
| Forms | React Hook Form + `@hookform/resolvers` | 7.93 / 7.0 |
| Charts | Recharts | 3.11.3 |
| Icons | Lucide React | 1.91 |
| Data store | Google Sheets API | REST v4 |
| Google auth | `google-auth-library` (JWT service account) | 10.9.1 |
| File storage | Tigris, AWS SDK v3 S3 client | 3.1189 |
| AI | OpenAI SDK behind a provider interface | 6.49 |
| Tests | Vitest, Testing Library, Playwright | 4.1 / 16.3 / 1.66 |
| Runtime | Node.js 20.9+ (Node 22 LTS recommended) | — |

> Versions are pinned or caret-pinned in `package.json`. Follow current official documentation when upgrading; Next.js 16 has breaking changes from earlier versions (notably `proxy.ts` instead of `middleware.ts`, Cache Components and typed route helpers).

---

## 3. System context

```mermaid
flowchart LR
  Visitor[Google searcher / visitor] -->|HTTPS| Public[Next.js public site]
  Staff[Admin staff] -->|HTTPS + session| Admin[Next.js admin app]

  Public --> Cache[Next.js cache / static shell]
  Public -->|POST /api/leads| Leads[Lead endpoint]
  Leads --> Services[Domain services]
  Admin --> Auth[Auth + RBAC]
  Auth --> Services
  Services --> Sheets[(Google Sheets)]
  Services --> Storage[(Tigris S3)]
  Services --> AI[OpenAI provider]
  Services --> GSC[Search Console API]
  Services --> Mail[Email provider]
  Cron[Scheduler] -->|Bearer CRON_SECRET| Jobs[Backup / retry / reminder routes]
  Jobs --> Sheets
  Jobs --> Storage
```

### Trust boundaries

- **Browser** is untrusted. All authorisation and validation is repeated on the server.
- **Next.js server** holds all Google, Tigris, OpenAI and email credentials.
- **Google Sheets** is the system of record for this phase, but it is a shared spreadsheet service — not a database.
- **Tigris** stores uploaded media in one bucket. Public asset folders (`products`, `brands`, `blogs`, `brochures`) serve direct public URLs; private folders (`documents`) are only served through short-lived signed URLs. See [storage-tigris.md](./storage-tigris.md).
- **OpenAI** receives only non-customer marketing inputs. Customer PII is never sent to the AI provider.

---

## 4. Layered architecture

The dependency rule is one-way:

```text
app/ (routing, layouts, pages, route handlers)
  -> features/ (schemas, services, server actions)
    -> lib/ (integrations, repositories, utilities)
      -> external services
```

UI components may import types, config and formatting utilities. They must not import repositories, services or integration clients.

```text
src/
  app/                         Route composition only
    (public)/                  Public marketing site
    (auth)/login/              Sign-in
    (admin)/admin/             Protected admin application
    api/                       Public/cron/streaming route handlers
    sitemap.ts robots.ts       SEO routes
    error.tsx global-error.tsx
  components/
    ui/                        shadcn/ui primitives
    public/                    Public-site components
    admin/                     Admin components
    shared/                    Shared presentational components
  features/
    auth/                      Login, session, password, RBAC guards
    leads/                     Lead schema/service/repository/actions
    customers/
    pipeline/
    follow-ups/
    appointments/
    products/
    brands/
    categories/
    locations/
    blog/
    pages/
    keywords/
    seo/                       Metadata, JSON-LD, sitemap, GSC queries
    ai/                        Briefs, drafts, structured output validation
    analytics/
    users/
    settings/
    audit/
    media/
    notifications/
  lib/
    sheets/                    Sheets client, schema, repository, cache, retry
    tigris/                   Tigris S3 client, presigned upload/download, upload validation
    google/                    Shared Google auth + Sheets + GSC clients
    ai/                        Provider interface + OpenAI implementation
    auth/                      Session token, password hashing, permissions
    seo/                       URL/metadata helpers
    validation/                Shared Zod primitives
    rate-limit/                Memory and Redis-compatible limiter abstraction
    logging/                   Structured JSON logger + request context
    errors/                    AppError, API/action error mapping
    audit/                     Audit event writer
    utils/                     Phone, dates, IDs, CSV, redaction
  config/
    env.ts                     Zod-validated environment access
    permissions.ts             Roles, permissions and matrix
    site.ts                    Brand/legal constants
  types/
    domain.ts                  Core entity and enum types
  tests/                       Unit, integration and E2E tests
  docs/                        Architecture and operations documentation
  scripts/                     One-time setup/bootstrap/backup scripts
```

### Feature module contract

Each domain module follows the same shape where applicable:

```text
features/leads/
  lead.schema.ts        Zod input/output schemas
  lead.types.ts         Module-specific types
  lead.repository.ts    Sheet mapping + data access (server-only)
  lead.service.ts       Business rules, permission-aware queries (server-only)
  lead.actions.ts       'use server' entry points
  queries.ts            Cached public queries, if any
```

Rules:

- Route handlers and server actions are thin: authenticate → validate → call service → map response.
- Services own business rules (dedupe, status transitions, publish gates, notification outbox).
- Repositories own Sheet layout, row mapping and batch operations.
- `server-only` is imported by repositories, services and integrations so a client component cannot accidentally bundle them.
- No secrets or raw Google/Tigris/OpenAI clients in client components.

---

## 5. Route map

### Public (indexable where marked)

| Route | Purpose | Indexing |
| --- | --- | --- |
| `/` | Homepage | index |
| `/hearing-aids` | Catalogue / product listing | index |
| `/hearing-aids/[slug]` | Product detail | index |
| `/hearing-aid-brands` | Brand index | index |
| `/hearing-aid-brands/[slug]` | Brand detail | index |
| `/hearing-aid-types` | Category/style index | index |
| `/hearing-aid-types/[slug]` | Category detail | index |
| `/hearing-aid-prices` | Pricing guidance | index |
| `/hearing-aids-in/[state]` | State landing page | index only if published and substantive |
| `/hearing-aids-in/[state]/[city]` | City landing page | index only if verified service + unique content |
| `/blog` | Article index | index |
| `/blog/[slug]` | Article | index when published |
| `/book-callback` | Callback request page | index |
| `/about` | Company information | index |
| `/contact` | Contact information | index |
| `/privacy` | Privacy notice | index |
| `/terms` | Terms | index |
| `/disclaimer` | Medical/content disclaimer | index |
| `/thank-you` | Post-submit confirmation | noindex |
| Filtered catalogue/search URLs | Filters, sorts, empty combinations | canonical to base or noindex |

### Auth

| Route | Purpose |
| --- | --- |
| `/login` | Staff sign-in (no public registration) |

### Admin (always `noindex`, session required)

```text
/admin                         Dashboard
/admin/leads                   Lead list (search, filters, pagination)
/admin/leads/[id]              Lead detail, activity, assignment, conversion
/admin/customers               Customer list
/admin/customers/[id]          Customer detail
/admin/pipeline                Kanban/list pipeline
/admin/follow-ups              Follow-up queue and calendar
/admin/appointments            Appointment management
/admin/content/products        Product catalogue management
/admin/content/brands          Brands
/admin/content/categories      Categories
/admin/content/locations       Location landing pages
/admin/content/blog            Blog posts
/admin/content/pages           Static/legal pages
/admin/content/media           Media library
/admin/seo/keywords            Keyword management
/admin/seo/pages               SEO metadata overrides
/admin/seo/search-console      Search Console insights
/admin/seo/content-assistant   AI content assistant
/admin/analytics               Analytics and reports
/admin/users                   User management
/admin/settings                Settings and integrations status
/admin/audit-logs              Audit trail
```

### API

| Route | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/leads` | POST | public | Callback enquiry (JSON or form-encoded) |
| `/api/health` | GET | public | Liveness/readiness (no secrets, no PII) |
| `/api/uploads/presign` | POST | session + media permission | Presigned upload |
| `/api/uploads/confirm` | POST | session + media permission | Verify object and write Media record |
| `/api/media/[id]/download` | GET | session + permission | Short-lived signed download for private files |
| `/api/ai/generate` | POST | session + `ai:use` | AI generation / streaming |
| `/api/seo/search-console` | GET | session + `gsc:view` | Search Console query proxy |
| `/api/cron/notifications` | POST | `CRON_SECRET` | Retry notification outbox |
| `/api/cron/reminders` | POST | `CRON_SECRET` | Follow-up/appointment reminders |
| `/api/cron/backup` | POST | `CRON_SECRET` | Export sheets to private Tigris |
| `/api/cron/gsc-sync` | POST | `CRON_SECRET` | Optional keyword position refresh |

All admin mutations use Server Actions. Route handlers are reserved for public endpoints, streaming, downloads, cron and integration webhooks.

---

## 6. Rendering and caching

Next.js 16 Cache Components (`cacheComponents: true`) and Partial Prefetching (`partialPrefetching: true`) are enabled.

### Public pages

- Public content is served from a prerendered static shell.
- Sheet-backed reads are wrapped in `use cache` with `cacheLife` and `cacheTag`.
- Suggested lifetimes:
  - Product/brand/category/location lists: `revalidate` 5–15 minutes, `expire` 1 hour.
  - Blog/pages: `revalidate` 15 minutes, `expire` 1 day.
  - Sitemap: `revalidate` 1 hour.
  - Public settings/consent text: `revalidate` 5 minutes.
- Reads happen on revalidation, not on every visitor request. This is mandatory because the Google service account is a single user with a low per-user read quota.
- On publish/unpublish, the server action calls `revalidateTag(tag, 'max')`.
- Dynamic filters (`searchParams`) are isolated behind `<Suspense>` and are not part of the static shell.
- Dynamic route params use `generateStaticParams` for known published slugs; unknown slugs use the App Shell + ISR.
- Bots/crawlers receive metadata in the initial HTML; Next.js handles this streaming exception.

Cache tags:

```text
content:products
content:brands
content:categories
content:locations
content:blog
content:pages
content:settings
content:sitemap
```

### Admin pages

- Admin pages are request-time rendered and must not be shared in a public cache.
- `export const instant = false` is set on the admin layout so the session read can block that segment without instant-navigation validation noise.
- Session and user checks are still performed server-side in the layout and in every action.
- Admin list data is filtered and paginated server-side. It is never cached in a cross-user shared cache.
- Per-request memoisation (`React.cache`) prevents duplicate reads inside one render.
- An in-process user/session cache with a **short TTL (≤ 60 seconds)** is used to protect the Google read quota. Role/status changes invalidate it locally and become effective within the TTL on other instances.

### Cache Components constraints to respect

- `cookies()`, `headers()` and `searchParams` must not be read inside a plain `use cache` function.
- Server actions that mutate data call `revalidateTag` / `updateTag` before redirects.
- Do not put mobile numbers, emails, tokens or other PII in cache keys or cache tags (they are stored in plain text).

---

## 7. Core workflows

### 7.1 Callback enquiry

```mermaid
sequenceDiagram
  participant V as Visitor
  participant F as Callback form
  participant A as POST /api/leads
  participant R as Rate limiter
  participant S as Lead service
  participant G as Google Sheets
  participant N as Notification outbox
  participant M as Sales

  V->>F: Name, mobile, consent
  F->>A: JSON / form data + submission id
  A->>A: Origin + body size + honeypot + optional Turnstile
  A->>R: IP/mobile limits
  A->>A: Zod validation + consent = true
  A->>S: createEnquiry()
  S->>G: Check recent duplicate / idempotency key
  alt duplicate within window
    S->>G: Append repeat-enquiry activity to existing lead
    S-->>A: Generic success
  else new enquiry
    S->>G: Append lead + submission key
    S->>N: Append notification job
    S-->>A: Generic success
    N-->>M: Email/notification (retried by cron)
  end
  A-->>V: Success state (no lead enumeration)
```

Rules:

- Name: 2–80 visible characters after trimming and control-character removal.
- Mobile: normalise Indian numbers (`+91`, leading `0`, spaces/hyphens) to 10 digits matching `[6-9]\d{9}`.
- Consent: must be boolean `true`; store the consent text version and timestamp.
- No OTP step, no password, no email requirement.
- Duplicate window is configurable (default 24 hours). Duplicate handling must not reveal whether a number already exists.
- Idempotency key (`submission_id`, a client-generated UUID) prevents double writes on retry.
- A successful response is generic: “Thank you. Our team will contact you shortly.” No “new lead” vs “existing lead” distinction.
- Lead capture must fail loudly (clear error + verified contact fallback) rather than silently discard data if Sheets is unavailable.

### 7.2 Admin authentication and RBAC

1. Login form posts a Server Action.
2. Rate limit by IP + email; generic failure message.
3. Look up user by normalised email; verify scrypt password hash in constant time.
4. Check status, lockout and failed-attempt counters.
5. Issue a signed, HttpOnly, Secure (production), SameSite=Lax session cookie:
   - `sub` user id
   - `sv` session version
   - `jti`, `iat`, `exp`
6. Audit login success/failure.
7. Every admin page/action re-verifies the token and loads the user record from a short cache.
8. `requirePermission()` checks the server-side permission matrix. Data-scoped permissions (e.g. assigned-only) are enforced in the service query, not just in the UI.
9. Logout revokes the current token via `jti` denylist until expiry and clears the cookie. Password change/suspension increments `session_version`.

### 7.3 Content publishing

```text
Draft -> In review -> Approved -> Published -> Archived
```

- Content editors create/edit drafts.
- Audiologist/Content Reviewer approves medical or product-claim content.
- Publish requires reviewer approval + `blog:publish` / `pages:publish` / `products:publish`.
- Publish action writes history/audit, sets `published_at`, revalidates the relevant content tag.
- AI-assisted drafts are marked `ai_assisted = TRUE` and cannot bypass review.
- Location pages additionally require verified service availability and reviewer sign-off.

### 7.4 AI content

- Admin requests a brief, outline, metadata set, FAQ set or draft.
- Server checks `ai:use`, per-user daily quota and budget.
- Service builds a versioned prompt using only supplied facts (no customer PII).
- Provider abstraction calls OpenAI and validates structured output with Zod.
- The job is recorded in `AiJobs` with model, token usage, cost estimate and links to the entity.
- Output is shown as a draft with sources and warnings. Post-generation lint flags banned claims, invented prices, invented certifications and phone numbers.
- Publication always requires the normal human review workflow.

### 7.5 Search Console

- A read-only service account is added as a user to the verified Search Console property.
- The server calls the Search Analytics API with bounded date ranges and row limits.
- Results are cached for about one hour and shown as aggregates only.
- Attribution is honest: Google does not reliably expose the exact query for every organic visit. The app uses page/landing-page data and GSC aggregate queries; it does not claim to identify individual searchers.

### 7.6 Notifications

- Transactional writes append a `Notifications` row (outbox).
- A dispatcher attempts delivery via the configured email provider.
- Failures retry with backoff through `/api/cron/notifications`.
- Notification emails should contain a secure admin link and minimal PII; avoid mobile numbers in subject lines.
- In-app dashboard counters are derived from data, not a separate notification store.

---

## 8. Data architecture

- Google Sheets is the Phase 1 system of record, accessed only through `lib/sheets`.
- Every record has a prefixed ULID (e.g. `LEAD_01J...`). Spreadsheet row numbers are never used as permanent identifiers.
- Data is read with `valueRenderOption=UNFORMATTED_VALUE` and written with `valueInputOption=RAW` to prevent formula injection.
- Headers are validated against `src/lib/sheets/schema.ts`.
- Reads are batched (`values.batchGet`) and cached. Writes are batched where possible (`values.batchUpdate` / `batchUpdate` append requests).
- IDs, timestamps (ISO 8601 UTC), booleans (`TRUE`/`FALSE`), enums (snake_case) and JSON (stringified, versioned) are normalised at the repository boundary.
- Updates use a `version` column for optimistic concurrency. A conflict re-reads and retries once, then reports a conflict.
- Deletes are soft (`archived_at` / status), never physical, so audit and history survive.
- Full schema, quotas, backup and restore details: [`google-sheets-schema.md`](./google-sheets-schema.md).

---

## 9. Security and operations summary

- Session cookie is signed and HttpOnly; server-side RBAC on every action.
- CSRF protection relies on Next.js Server Action origin checks plus explicit origin checks on public JSON endpoints.
- Public enquiry: rate limiting, honeypot, minimum completion time, body-size cap, optional Cloudflare Turnstile, strict Zod validation, no lead enumeration.
- Login: rate limiting, lockout, scrypt password hashing, generic errors, audit.
- Secrets only in server environment variables. `.env*` is git-ignored, except `.env.example`.
- Security headers: HSTS in production, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, frame denial, admin `noindex`.
- Uploads: server-generated keys, MIME/size allowlist, per-folder visibility (public URL vs signed URL), short-lived signed URLs for private files.
- Audit log for auth, CRUD, exports, role/permission changes, settings, AI usage and publish actions. Changes are redacted.
- Structured JSON logs with request IDs and PII redaction. Audit events are separate from application logs.
- Backups: daily export of sheets to the private Tigris bucket + Drive version history; documented restore drill.

Details: [`security-rbac.md`](./security-rbac.md), [`operations.md`](./operations.md), [`environment.md`](./environment.md).

---

## 10. Deployment topology (initial)

```text
Internet
  -> Reverse proxy / CDN (TLS, HSTS, WAF/rate limits)
  -> Single Node.js instance running `next start`
       - Next.js server + ISR cache on persistent disk
       - in-memory rate limiting (single instance)
       - cron triggered by host scheduler
  -> Google Sheets / Tigris / OpenAI / Search Console / email provider
```

- Node.js 22 LTS recommended; Node 20.9+ is the minimum.
- A persistent disk is required for Next.js ISR output/cache and for predictable behaviour across restarts.
- Start with a single app instance because the default rate limiter and session user cache are process-local. Before horizontal scaling:
  - move rate limiting to Redis/WAF,
  - use a shared Next.js cache handler,
  - consider a single-writer queue for Sheets writes,
  - or migrate the operational store to a transactional database.
- Health endpoint: `/api/health` (no secrets). It reports app status and optional dependency flags without exposing credentials.
- Backups and notification retries run via authenticated cron routes with `CRON_SECRET`.

---

## 11. Scalability and known limits

Google Sheets imposes hard practical limits on this architecture:

- API quotas: 300 read requests/minute/project and 60 read requests/minute/user; 300 write requests/minute/project and 60 write requests/minute/user. The service account counts as one user.
- A single batch request counts as one API request, so batching and caching are required.
- A spreadsheet is limited to roughly 20 million cells / 100 MB. Performance degrades before that.
- No transactions across requests, no unique constraints, no joins, no indexes, no row-level locking, and last-write-wins on concurrent edits.
- A single batch request is atomic; a read-modify-write sequence is not.
- Sheets is appropriate for early-stage operational volume. If sustained enquiry volume approaches the 60 writes/minute ceiling or lead data exceeds practical sheet size, migrate operational data to a transactional store (PostgreSQL) while keeping Sheets as an export/reporting mirror.

Mitigations already in the design:

- ISR/`use cache` for all public content.
- Batch reads and short-TTL caches for admin.
- Outbox for notifications and non-critical side effects.
- Duplicate/idempotency checks with honest documentation of race limits.
- Archive strategy and separate audit/backup retention.
- Quota/429 alerting and exponential backoff with jitter.

---

## 12. Architecture decisions (ADR summary)

| # | Decision | Rationale | Consequence |
| --- | --- | --- | --- |
| 1 | Google Sheets as Phase 1 store | Business requirement, low setup cost | Must cache, batch, document non-transactional limits |
| 2 | Repository + service layering | Keeps Sheets replaceable | Slight boilerplate; strong testability |
| 3 | Prefixed ULIDs | Stable IDs, sortable, safe in Sheets | IDs are text, never row numbers |
| 4 | Signed session cookie + short user cache | Avoid session writes/reads per request | Revocation window ≤ TTL on other instances |
| 5 | Server-side RBAC matrix | Requirement; prevents UI-only security | Every action/query must call a guard |
| 6 | Route Handler for public leads | IP/rate-limit/origin control; idempotency | Duplicates Server Action logic? Kept separate by design |
| 7 | Server Actions for admin mutations | Type-safe, integrated revalidation | Must re-check auth in every action |
| 8 | `use cache` + tags for public content | Protects Sheets quota | Publish actions must revalidate tags |
| 9 | One Tigris bucket | Public vs private visibility via folder policy | Single env config, media:read/write RBAC |
| 10 | Outbox notifications | Lead capture must not depend on email | Requires cron retry |
| 11 | In-memory limiter default | No extra infrastructure | Must move to Redis/WAF before scale-out |
| 12 | AI provider abstraction + human review | Avoid lock-in and unsafe auto-publish | Adds review workflow and job tracking |
| 13 | No OTP, no scraping | Explicit business/ethical constraints | Enquiries are voluntary only |

---

## 13. Open decisions before build

These need business confirmation and do not block the architecture:

1. Verified business contact details (phone, email, WhatsApp) and whether a physical clinic exists in each location. These must come from real data, not placeholders.
2. Which states/cities are genuinely serviceable, and the content model for cities without a physical clinic.
3. Approved product/brand data sources, price policy and who signs off on specifications.
4. Email provider choice (Resend vs SMTP) and notification recipients.
5. OpenAI model selection and monthly budget.
6. Search Console property type (`sc-domain:` vs URL prefix) and service-account access.
7. Launch policy for indexing (`NEXT_PUBLIC_ALLOW_INDEXING`).
8. Data retention periods for leads, customers, recordings (if any), audit logs and backups, aligned with the DPDP Act 2023 and legal advice.

---

## 14. Approval gates

The build proceeds in the phases described in [`implementation-plan.md`](./implementation-plan.md). This architecture and project skeleton are Phase 0. No business module should be considered complete until:

- TypeScript, ESLint and tests pass.
- Authorisation is enforced server-side.
- Loading, empty, error and success states exist.
- PII/secret handling is reviewed.
- Documentation is updated.
