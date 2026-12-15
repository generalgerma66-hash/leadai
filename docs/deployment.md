# HearLead AI — Production Deployment Guide

**Status:** Operator guide. Running a build locally does **not** mean production deployment succeeded. Complete every gate below against the real staging/production environment and verify the deployed URL before calling a launch complete.

## 1. Prerequisites

- Node.js 22 LTS recommended (20.9+ minimum).
- npm.
- A Google Cloud project that owns the service account used by the app.
- One production Google spreadsheet and, ideally, a separate staging spreadsheet.
- One Tigris bucket for public assets plus private documents/backups (single bucket with prefix policies; see §6).
- A public HTTPS origin with TLS termination (reverse proxy, CDN, or platform router). A platform subdomain such as `https://<app>.onrender.com` is sufficient; DNS control is only needed for a custom domain.
- Optional: Search Console property, GA4 property, Resend account, Cloudflare Turnstile keys, OpenAI key.

## 2. Environment configuration

Copy `.env.example` to the host's secret store as `.env.local` (or platform env vars). Never commit real secrets.

Required server values:

| Variable | Notes |
| --- | --- |
| `NODE_ENV=production` | Enables secure cookies/HSTS behaviour in app config. |
| `APP_URL` | Public HTTPS origin, e.g. `https://hearlead.example`. Production validation rejects non-HTTPS and placeholder secrets. |
| `NEXT_PUBLIC_APP_URL` | Same public origin (browser-visible). |
| `NEXT_PUBLIC_APP_NAME` | Display name. |
| `SESSION_SECRET` | Random 32+ characters. Rotation signs out all staff sessions. |
| `SESSION_TTL_SECONDS` | Session lifetime; default 28800 (8h), min 900, max 86400. |
| `PASSWORD_RESET_TTL_MINUTES` | Reset-link lifetime; default 30. |
| `CRON_SECRET` | Random 16+ characters for future/external schedulers. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` / `GOOGLE_PRIVATE_KEY` | Service-account key; preserve `\n` escapes in env files. |
| `SHEETS_SPREADSHEET_ID` | Production spreadsheet ID (staging must use a different ID). |
| `TIGRIS_ACCESS_KEY_ID` / `TIGRIS_SECRET_ACCESS_KEY` / `TIGRIS_BUCKET_NAME` | Bucket-scoped credentials. |
| `TIGRIS_ENDPOINT`, `TIGRIS_REGION`, `TIGRIS_PUBLIC_URL_BASE`, `TIGRIS_FORCE_PATH_STYLE` | See [storage-tigris.md](storage-tigris.md). |

Optional integrations (leave disabled until configured and verified):

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | Search Console URL-prefix (HTML tag) verification token. Works on `*.onrender.com` without DNS edits. |
| `GSC_PROPERTY`, `GOOGLE_GSC_ENABLED`/`FEATURE_GSC`, `GSC_DATA_LAG_DAYS`, `GSC_CACHE_TTL_SECONDS` | Optional GSC data. Add the service account as a read-only user on the verified property. |
| `GA4_PROPERTY_ID`, `GOOGLE_GA4_ENABLED`/`FEATURE_GA4`, `GA4_CACHE_TTL_SECONDS` | GA4 Data API. Grant the service account Viewer access to the property. |
| `EMAIL_PROVIDER=resend`, `EMAIL_API_KEY`, `EMAIL_FROM` | Password-reset email delivery. Without this, use the super-admin-issued reset link flow. |
| `FEATURE_TURNSTILE`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Spam protection on the callback form. |
| `FEATURE_AI`, `OPENAI_API_KEY`, model/pricing/quota vars | AI features; keep disabled until guardrails and budgets are reviewed. |
| `NEXT_PUBLIC_ALLOW_INDEXING` | Keep `false` until launch approval; robots/sitemap honour it. |

Validate locally after setting env:

```bash
npm run build
```

## 3. Google Cloud and Sheets setup

1. Enable these APIs in the service-account project:
   - Google Sheets API (required).
   - Search Console API (only if GSC enabled).
   - Google Analytics Data API (only if GA4 enabled).
2. Create a dedicated service account with a JSON/PEM key stored only in host secrets. Prefer short-lived/workload identity where the platform supports it; rotate keys on schedule and on suspicion of compromise.
3. Create the production spreadsheet (see [google-sheets-schema.md](google-sheets-schema.md)). Freeze and protect row 1.
4. Share the spreadsheet with the service account as **Editor**. Do not share it publicly or with personal accounts used for daily work.
5. Verify/create headers:

   ```bash
   node scripts/verify-sheets.mjs --create   # creates missing worksheets/headers
   npm run sheets:verify                      # verify only, in CI/release checks
   ```

   The script reads `src/lib/sheets/worksheets.json`, the same contract the app enforces at runtime.
6. Create the first super-admin. Two options:

   Predefined credentials (recommended for Render): set
   `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` / `BOOTSTRAP_ADMIN_NAME`
   in the host env, then run once (safe to re-run):

   ```bash
   npm run admin:bootstrap
   ```

   Or generate a one-time random password:

   ```bash
   npm run admin:create -- --yes --email admin@example.com --name "Your Name"
   ```

   Record the password in a password manager, sign in, then immediately reset it via **Forgot password** or the admin reset-link flow. The script stores only a scrypt hash. The super admin then creates the remaining admin accounts at **/admin/users** and assigns roles. On Render, run the command in the Render Shell (env vars are already present).
7. Seed catalogue samples only in staging:

   ```bash
   npm run sheets:seed   # appends sample brands/categories/settings to empty sheets
   ```

8. Respect Sheets quota: the service account is one user (about 60 reads/min and 60 writes/min practical ceilings). Keep a single app instance until caches/limiters are shared; batch reads; never read Sheets per public visitor.

## 4. Tigris configuration

Follow [storage-tigris.md](storage-tigris.md). Summary:

1. Create one private bucket (for example `hearlead`).
2. Create bucket-scoped read/write credentials; store only server-side.
3. Allow anonymous `s3:GetObject` only on public prefixes (`products/`, `brands/`, `blogs/`, `brochures/`). Never expose `documents/` or `backups/`.
4. Uploads go through `POST /api/upload` (authenticated, same-origin, rate-limited, magic-byte validated). Private documents are served only via short-lived signed URLs.
5. Smoke-test a public image upload and a private PDF download in staging before launch.

## 5. Build and release

```bash
npm ci
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e   # after a production build exists
```

Deploy the built app with the production env:

```bash
npm run start -- -p 3000
```

Recommended production topology: TLS reverse proxy/CDN → single Node instance initially → Sheets/Tigris/Google APIs. Add a persistent disk only if the platform relies on local ISR/cache files; do not assume in-memory rate limits survive restarts or scale horizontally.

Pre-launch smoke checks on the deployed URL:

- `GET /api/health` → `200`, `env: "ok"` (add `?deep=1` once to check Sheets reachability; do not poll deep health aggressively).
- Public pages render; callback form validation works; a **staging** enquiry creates exactly one lead (duplicate submit reuses/idempotently handles it).
- Staff login works; wrong password fails generically; logout revokes the session; an executive cannot open another executive's lead.
- Security headers present (CSP, HSTS on HTTPS, `nosniff`, frame denial, referrer/permissions policy).
- Admin routes are `noindex`; sitemap contains only publishable URLs.

## 6. Domain and SSL

- Point DNS to the host/router; terminate TLS at the proxy/CDN with a valid certificate and automatic renewal.
- Set `APP_URL` and `NEXT_PUBLIC_APP_URL` to the exact public HTTPS origin (no trailing path). Same-origin checks compare against the request host and this origin.
- Enable HSTS at the edge or rely on the app header in production (`max-age=63072000; includeSubDomains; preload` — only preload after confirming every subdomain is HTTPS-ready).
- Redirect all HTTP to HTTPS. Keep `NEXT_PUBLIC_ALLOW_INDEXING=false` until SEO launch approval.

### 6a. Render subdomain (no custom domain)

The public site can be indexed on its `*.onrender.com` URL without owning a
custom domain:

1. Set both `APP_URL` and `NEXT_PUBLIC_APP_URL` to the exact service URL, e.g.
   `https://hearlead-ai.onrender.com` (no trailing slash). Canonical tags,
   `robots.txt`, `sitemap.xml` and JSON-LD all use this origin.
2. Set `NEXT_PUBLIC_ALLOW_INDEXING=true` on the public production service.
   If the variable is omitted, the app enables indexing automatically whenever
   Render injects `RENDER_EXTERNAL_URL`; it also ignores a stale
   `NEXT_PUBLIC_APP_URL=http://localhost:3000`. Set the flag to `false` to keep
   staging/previews out of search results.
3. In Google Search Console add a **URL-prefix** property for the same
   `https://<service>.onrender.com/` URL, verify it with the HTML tag method
   (`NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`), then submit
   `https://<service>.onrender.com/sitemap.xml`.
4. After deploying, confirm `https://<service>.onrender.com/robots.txt` allows
   crawling and lists the sitemap, and that page source contains a canonical
   link to the Render URL (not localhost).

## 7. Logging and monitoring

- The app emits structured JSON logs with request IDs and redacted context (passwords, tokens, emails, mobiles, and bearer credentials are redacted defensively). Ship stdout to the platform log store; never log query strings that may contain mobiles.
- Alert on: sustained 5xx, failed lead writes, Sheets 429/quota errors, Tigris upload failures, login lockout spikes, and backup failures.
- Monitor `/api/health` from outside (shallow check frequently; deep Sheets check sparingly).
- Review `Audit_Logs` for login failures/lockouts, user/role changes, exports, privacy deletions, media changes, and publishes. Audit recording is best-effort and must be monitored: if writes fail, treat it as an operational incident.
- Track AI spend/quotas if AI is enabled (`AiJobs`), and Search Console/GA4 absence as a configuration state, not as zero traffic.

## 8. Backup and restore

Automated in-app cron backup routes are **not** implemented; schedule the operator script externally (host cron/systemd/CI) at least daily:

```bash
npm run backup:sheets   # gzip JSON export of every worksheet → s3://<bucket>/backups/<timestamp>/sheets.json.gz
```

Also enable Google Drive version history as a secondary safety net (not the primary backup).

Restore drill (before launch and quarterly):

1. Provision a staging spreadsheet and run `verify-sheets --create` against it.
2. Download the latest `backups/.../sheets.json.gz` from the private prefix; decompress and restore values into staging (or use Sheets UI copy for a small drill, recording exactly what was restored).
3. Point a staging deployment at the staging spreadsheet; verify headers, row counts, one lead read/write, one login, and one catalogue read.
4. Record drill date, backup key, duration, and gaps in the ops log.

Backups contain personal data. Keep the `backups/` prefix private, encrypted at rest by the provider, access-logged, and retained on a rolling cycle (recommended: 35 days unless legal requires longer). Test restore before you need it.

## 9. Rollback

- Deploy immutable artifacts; keep the previous build and its matching env values.
- Roll back by redeploying the previous artifact. Sheets data is **not** rolled back by a deploy; use backups/audit history for data recovery.
- After rollback: verify headers, health endpoint, staff login, and one staging lead submission. If schema changed, roll the spreadsheet headers forward/back with `verify-sheets` deliberately — never edit production headers casually.

## 10. Release checklist

- [ ] `npm ci`, lint, typecheck, unit tests, E2E, and production build pass on the release commit.
- [ ] Production env set from the secret manager; no placeholder secrets; `APP_URL` is HTTPS.
- [ ] Sheets API enabled; spreadsheet shared only with the service account (Editor); headers verified.
- [ ] First super-admin created via script; temporary password rotated; no credentials in source/tickets.
- [ ] Tigris bucket/policies verified; public/private prefixes smoke-tested.
- [ ] GSC/GA4/Turnstile/AI/email enabled only where configured and verified; disabled features show “not configured”, never fake zeros.
- [ ] Domain/TLS/HSTS live; admin `noindex`; indexing flag set per launch decision.
- [ ] Backup script scheduled; first backup object verified; restore drill recorded.
- [ ] Alerts/logs/audit review path staffed; incident owner named.
- [ ] Privacy notice, consent version, retention periods, and DPDP readiness reviewed by the business owner (see the security checklist).

## 11. Known limitations

- **Single-instance assumptions:** login/API rate limits, session-revocation denylist, and some caches are process-local. Horizontal scaling needs a shared limiter/session store (for example Redis) behind the existing interfaces.
- **Google Sheets ceiling:** no transactions, unique constraints, joins, or strong isolation; writes are quota-limited per user. Plan PostgreSQL migration before sustained high volume.
- **Logout revocation** is held in process memory plus `session_version` checks in the database; a restart forgets the in-memory denylist, but version checks still revoke role/password changes.
- **Email delivery** for password resets/notifications uses Resend when configured. Without it, use the super-admin-issued reset link; there is no SMTP sender in the bundle.
- **No in-app backup/reminder/GSC-sync schedulers** are bundled. Schedule `backup-sheets.mjs` externally; lead-notification dispatch now has a cron-secret route (`POST /api/cron/notifications`) for the host scheduler, while reminder/GSC-sync jobs still need operator scheduling/implementation before enabling those workflows at scale.
- **Revenue** is not recorded as an actual sale amount anywhere in the current schema, so analytics reports it as “not recorded” rather than estimating from catalogue prices.
- **Retention enforcement** is policy + privacy-deletion operations, not an automated purge job. Run the documented review/anonymisation cadence until a scheduled retention job is implemented and tested.
- **Deployment itself is out of band:** this repository can be built and verified locally/CI, but production success requires the host, DNS, secrets, and smoke checks above to be executed and observed on the real environment.
