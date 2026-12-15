# HearLead AI

Pan-India hearing-aid enquiry platform: a public, SEO-first website with a voluntary callback form, plus a secure admin CRM for leads, appointments, catalogue, content, SEO, analytics, and privacy operations.

## Stack

Next.js 16 (App Router, Cache Components, Turbopack) · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui · Zod · React Hook Form · Recharts · Google Sheets API · Tigris S3 · Google Search Console / GA4 Data APIs (optional) · OpenAI (optional, guarded)

## Local development

```bash
npm install
cp .env.example .env.local   # fill server-only secrets; never commit .env.local
npm run sheets:verify        # check worksheet headers (add --create via the script directly if needed)
npm run dev
```

Open http://localhost:3000.

Create the first super-admin. Either use predefined credentials from
`BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` / `BOOTSTRAP_ADMIN_NAME`:

```bash
npm run admin:bootstrap
```

or generate a random one-time password (record it in a password manager):

```bash
npm run admin:create -- --yes --email admin@example.com --name "Your Name"
```

Sign in at `/login`, then use **Forgot password** (or an existing super admin's reset link) to set a permanent password. The super admin creates the remaining admin accounts at **/admin/users**.

## Scripts

```bash
npm run dev            # development server
npm run build          # production build
npm run start          # run the production build
npm run lint           # ESLint
npm run typecheck      # Next typegen + TypeScript
npm run test           # Vitest unit/integration/API tests
npm run test:e2e       # Playwright browser tests (needs a production build)
npm run sheets:verify  # verify Google Sheets worksheet headers
npm run backup:sheets  # export all worksheets to private Tigris backups/
```

## Principles

- Voluntary, consent-based enquiries only. No OTP, scraping, or purchased lead lists.
- No fabricated reviews, addresses, prices, specs, rankings, sessions, or medical claims.
- AI output is always a draft pending human review; it never auto-publishes or contacts customers.
- GA4 sessions, Search Console clicks/impressions, and CRM enquiries are reported as separate sources.
- Authorisation, scoping, validation, and rate limiting are enforced server-side.
- Google Sheets is the Phase-1 store; it is not transactional. Cache, batch, and respect quota limits.

## Documentation

- [Deployment guide](docs/deployment.md) — production build, environment, Google/Tigris setup, SSL/domain, backup, monitoring, rollback
- [Final architecture](docs/final-architecture.md)
- [API documentation](docs/api.md)
- [Security checklist](docs/security-checklist.md) · [Security audit report](docs/security-audit.md)
- [Production readiness](docs/production-readiness.md)
- [Testing report](docs/testing-report.md)
- [Environment](docs/environment.md)
- [Google Sheets schema](docs/google-sheets-schema.md)
- [Tigris storage](docs/storage-tigris.md)
- [Security & RBAC](docs/security-rbac.md)
- [Operations runbook](docs/operations.md)
- [Architecture](docs/architecture.md)
- [SEO & content](docs/seo-content.md)

See **Known limitations** in the deployment guide before launch (single-instance in-memory limiters/caches, Sheets quota ceiling, optional integrations, and backup scheduling).

## Project layout

```text
src/
  app/         routes and layouts ((public) / (auth) / (admin) + api)
  components/  ui, public, admin
  features/    domain modules (schemas, services, actions)
  lib/         integrations and utilities (sheets, storage, ai, auth, audit, security, ...)
  config/      env, permissions, site constants
  types/       domain types
docs/          design, security, operations and deployment documentation
scripts/       Sheets verification/seed, admin provisioning, backup export
```
