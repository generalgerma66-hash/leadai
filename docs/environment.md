# HearLead AI — Environment & Configuration

**Status:** Proposed for approval  
**Last updated:** 12 December 2026  
**Companion docs:** [`architecture.md`](./architecture.md), [`security-rbac.md`](./security-rbac.md), [`operations.md`](./operations.md)

---

## 1. Principles

- All configuration is validated at boot by `src/config/env.ts` using Zod.
- **Server-only** variables must never be exposed to the browser. Only `NEXT_PUBLIC_*` variables reach the client.
- `.env*` files are git-ignored; only `.env.example` (with placeholders) is committed.
- Missing or malformed required variables cause a clear, fail-fast error.
- Secrets are rotated on a schedule and on suspected compromise.

---

## 2. Variable catalogue

### 2.1 Core

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `NODE_ENV` | server | yes | `development` / `test` / `production` |
| `APP_URL` | server | yes | Canonical origin, e.g. `https://hearlead.example` |
| `SESSION_SECRET` | server | yes | ≥32-byte random string for signing session cookies |
| `CRON_SECRET` | server | yes | Bearer secret for cron routes |
| `LOG_LEVEL` | server | no | `debug` / `info` / `warn` / `error` (default `info`) |
| `BOOTSTRAP_ADMIN_EMAIL` | server | no | Email for the predefined first super-admin (`npm run admin:bootstrap`) |
| `BOOTSTRAP_ADMIN_PASSWORD` | server | no | Predefined super-admin password (≥12 chars). Leave blank to generate a one-time random password |
| `BOOTSTRAP_ADMIN_NAME` | server | no | Display name for the bootstrap super-admin (default `Super Admin`) |

The bootstrap admin is created by `npm run admin:bootstrap` (idempotent). Once
signed in, the super admin creates all other admin/staff accounts at
`/admin/users` and assigns their roles.

### 2.2 Public (browser-visible)

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_NAME` | client | yes | Brand name |
| `NEXT_PUBLIC_APP_URL` | client | yes | Public origin, mirrors `APP_URL`. On Render use `https://<service>.onrender.com`; when unset or localhost the app falls back to Render's `RENDER_EXTERNAL_URL`. |
| `NEXT_PUBLIC_ALLOW_INDEXING` | client | no | `true`/`false`; gates robots/sitemap indexing. When unset, defaults to `true` on Render (detected via `RENDER_EXTERNAL_URL`) and `false` elsewhere. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | client | no | Cloudflare Turnstile site key (if enabled) |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | client | no | Google Search Console `google-site-verification` meta content (if using HTML-tag verification) |

> Never place Google, Tigris, OpenAI, email or session secrets in `NEXT_PUBLIC_*`.

### 2.2a Verifying Search Console on Render (no DNS access)

`*.onrender.com` subdomains cannot receive DNS records, so the **Domain property**
verification (TXT/CNAME) is impossible. Google does not require DNS; use a
**URL-prefix property** with one of these methods instead:

| Method | How | App support |
| --- | --- | --- |
| HTML tag (recommended) | Add `https://<app>.onrender.com/` as a URL-prefix property, pick "HTML tag", copy the token into `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`. | `src/app/layout.tsx` emits `<meta name="google-site-verification">` in `<head>` via the Next.js `metadata.verification` field. |
| HTML file | Download the `google<token>.html` file Google gives you, place it at `public/google<token>.html`, then redeploy. | Served at `https://<app>.onrender.com/google<token>.html`. |
| Google Analytics / Tag Manager | If GA4 or GTM is already installed, Google can verify through the account that owns it. | Only if the tag is present. |

After verification, grant the existing Google service account **read-only** access
to the property (Settings → Users and permissions) so the optional GSC data
integration in §2.4 works. The service account is added by email; no DNS change
is required.

### 2.3 Google Sheets / service account

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | server | yes | Service account email |
| `GOOGLE_PRIVATE_KEY` | server | yes | Private key with `\n` escapes preserved |
| `GOOGLE_PROJECT_ID` | server | no | Google Cloud project id |
| `SHEETS_SPREADSHEET_ID` | server | yes | Target spreadsheet id |

### 2.4 Search Console

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `GSC_PROPERTY` | server | no | `sc-domain:example.com` or URL prefix |
| `GOOGLE_GSC_ENABLED` | server | no | `true` to enable Search Console proxy |
| `GSC_DATA_LAG_DAYS` | server | no | Reporting delay assumed before Search Console days are treated as complete (default `3`) |
| `GSC_CACHE_TTL_SECONDS` | server | no | Search Console query cache TTL (default `3600`) |

The GSC integration reuses the service account, which is added as a read-only user to the property.

### 2.4a Google Analytics 4

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `GA4_PROPERTY_ID` | server | no | Numeric GA4 property ID (handled with or without the `properties/` prefix) |
| `GOOGLE_GA4_ENABLED` | server | no | `true` to enable GA4 Data API reporting |
| `GA4_CACHE_TTL_SECONDS` | server | no | GA4 query cache TTL (default `3600`) |

The GA4 integration reuses the service account, which needs Viewer access to the GA4 property. GA4 sessions are reported separately from Search Console clicks/impressions and CRM enquiries.

### 2.5 Tigris / S3

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `TIGRIS_ACCESS_KEY_ID` | server | yes | S3 access key |
| `TIGRIS_SECRET_ACCESS_KEY` | server | yes | S3 secret |
| `TIGRIS_BUCKET_NAME` | server | yes | Bucket that stores all uploaded media |
| `TIGRIS_ENDPOINT` | server | no | Default `https://t3.storage.dev` |
| `TIGRIS_REGION` | server | no | Default `auto` |
| `TIGRIS_PUBLIC_URL_BASE` | server | no | Public CDN origin for public assets; derived from the endpoint when empty |
| `TIGRIS_FORCE_PATH_STYLE` | server | no | `true` for endpoints without wildcard DNS (default `false`) |
| `TIGRIS_BUCKET_PUBLIC` | server | no | Legacy split-bucket name (optional, unused by default) |
| `TIGRIS_BUCKET_PRIVATE` | server | no | Legacy split-bucket name (optional, unused by default) |

Client config: `region: 'auto'`, `endpoint: 'https://t3.storage.dev'`, `forcePathStyle: false`. Public object URLs use virtual-hosted addressing (`https://<bucket>.t3.storage.dev/<key>`). See [storage-tigris.md](./storage-tigris.md) for bucket setup, folders and the signed-URL policy.

### 2.6 AI provider

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | server | no* | Required if AI features enabled |
| `OPENAI_MODEL` | server | no | Default model id |
| `AI_DAILY_QUOTA_PER_USER` | server | no | Daily generation cap per user |
| `AI_MONTHLY_BUDGET_USD` | server | no | Soft budget cap |

`*` AI is optional in Phase 1; keep disabled unless configured.

### 2.7 Email / notifications

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `EMAIL_PROVIDER` | server | no | `resend` / `smtp` |
| `EMAIL_API_KEY` | server | no | Provider API key |
| `EMAIL_FROM` | server | no | Sender address |
| `NOTIFY_TO_SALES` | server | no | Sales notification recipient(s), comma-separated |

### 2.8 Abuse protection

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `TURNSTILE_SECRET_KEY` | server | no | Cloudflare Turnstile secret |
| `LEAD_DUPLICATE_WINDOW_HOURS` | server | no | Duplicate window (default `24`) |
| `LEAD_RATE_LIMIT_PER_HOUR` | server | no | Per-IP lead submissions per hour |

### 2.9 Feature flags

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `FEATURE_AI` | server | no | `true` to enable AI routes |
| `FEATURE_GSC` | server | no | `true` to enable Search Console |
| `FEATURE_GA4` | server | no | `true` to enable GA4 reporting |
| `FEATURE_TURNSTILE` | server | no | `true` to require Turnstile |

---

## 3. Example `.env.example`

```dotenv
# Core
NODE_ENV=development
APP_URL=http://localhost:3000
SESSION_SECRET=replace-with-32-plus-random-bytes
CRON_SECRET=replace-with-random-cron-secret
LOG_LEVEL=info

# First super-admin (npm run admin:bootstrap; then create staff at /admin/users)
BOOTSTRAP_ADMIN_EMAIL=
BOOTSTRAP_ADMIN_PASSWORD=
BOOTSTRAP_ADMIN_NAME=Super Admin

# Public
NEXT_PUBLIC_APP_NAME=HearLead AI
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_ALLOW_INDEXING=false
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=

# Google Sheets
GOOGLE_SERVICE_ACCOUNT_EMAIL=service-account@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GOOGLE_PROJECT_ID=
SHEETS_SPREADSHEET_ID=

# Search Console (optional)
GSC_PROPERTY=
GOOGLE_GSC_ENABLED=false
GSC_DATA_LAG_DAYS=3
GSC_CACHE_TTL_SECONDS=3600

# GA4 Data API (optional)
GA4_PROPERTY_ID=
GOOGLE_GA4_ENABLED=false
GA4_CACHE_TTL_SECONDS=3600

# Tigris
TIGRIS_ACCESS_KEY_ID=
TIGRIS_SECRET_ACCESS_KEY=
TIGRIS_BUCKET_NAME=hearlead
TIGRIS_ENDPOINT=https://t3.storage.dev
TIGRIS_REGION=auto
TIGRIS_PUBLIC_URL_BASE=
TIGRIS_FORCE_PATH_STYLE=false
TIGRIS_BUCKET_PUBLIC=
TIGRIS_BUCKET_PRIVATE=

# AI (optional)
OPENAI_API_KEY=
OPENAI_MODEL=
AI_DAILY_QUOTA_PER_USER=20
AI_MONTHLY_BUDGET_USD=50

# Email (optional)
EMAIL_PROVIDER=
EMAIL_API_KEY=
EMAIL_FROM=
NOTIFY_TO_SALES=

# Abuse protection
TURNSTILE_SECRET_KEY=
LEAD_DUPLICATE_WINDOW_HOURS=24
LEAD_RATE_LIMIT_PER_HOUR=5

# Feature flags
FEATURE_AI=false
FEATURE_GSC=false
FEATURE_TURNSTILE=false
```

---

## 4. Handling the Google private key

- Store with literal `\n` sequences; the env loader replaces `\n` with real newlines.
- Do not commit the key. Do not print it in logs.
- If the key leaks, rotate it in Google Cloud and redeploy.

---

## 5. Validation contract (`src/config/env.ts`)

- Separate server schema and client schema.
- Server schema parsed only in server modules; importing it from a client component must fail at build time.
- Coerce booleans (`"true"`/`"false"`) and integers with clear errors.
- Export a typed `env` object; no `process.env` access scattered through the codebase.
- In tests, provide a validated fixture rather than reading real secrets.

---

## 6. Environments

| Environment | Spreadsheet | Tigris bucket | AI | Indexing |
| --- | --- | --- | --- | --- |
| Local | staging sheet | staging bucket | off by default | off |
| Staging | staging sheet | staging bucket | optional | off |
| Production | production sheet | production bucket | per policy | per launch policy |

Never point local or staging at production data.

---

## 7. Secret rotation checklist

- [ ] Generate new secret/key.
- [ ] Update environment in the host.
- [ ] Redeploy.
- [ ] Verify health and a smoke flow.
- [ ] Revoke the old secret/key.
- [ ] Note rotation in the operations log.
