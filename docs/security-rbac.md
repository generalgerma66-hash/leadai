# HearLead AI — Security & RBAC
- Define retention periods for leads, customers, audit logs and backups (owner to confirm).
| `privacy:manage` | Yes | No | No | Yes | No | No |
# HearLead AI — Security & RBAC

**Status:** Proposed for approval  
**Last updated:** 12 December 2026  
**Companion docs:** [`architecture.md`](./architecture.md), [`environment.md`](./environment.md), [`operations.md`](./operations.md)

---

## 1. Security principles

1. **The browser is untrusted.** Every authorisation and validation decision is repeated on the server.
2. **Least privilege.** Each role gets only the permissions it needs; data visibility is scoped.
3. **Defence in depth.** Session checks, permission checks and data scoping are independent layers.
4. **No secrets on the client.** Google, Tigris, OpenAI, email and session secrets live only in server env vars.
5. **Fail closed.** Missing config or missing permission denies access rather than allowing it.
6. **Audit everything important.** Auth, CRUD, exports, role changes, settings, AI usage and publish actions are logged.
7. **Honest data handling.** No scraping, no purchased lists, no de-anonymisation, no OTP in the enquiry flow.

---

## 2. Roles

| Role | Key | Primary responsibility |
| --- | --- | --- |
| Super Admin | `super_admin` | Full access, user/role management, settings, integrations |
| SEO Manager | `seo_manager` | Keywords, SEO metadata, Search Console, content SEO approval (non-medical) |
| Content Editor | `content_editor` | Draft and edit content, media, product copy |
| Sales Manager | `sales_manager` | All leads, assignment, pipeline oversight, team reporting |
| Sales Executive | `sales_executive` | Assigned leads, follow-ups, appointments for those leads |
| Audiologist Reviewer | `audiologist_reviewer` | Medical/claim approval, product spec verification |

A single user has exactly one role in Phase 1. Multi-role support is a future consideration, not a Phase 1 requirement.

---

## 3. Permission catalog

Permissions are named `resource:action`. The canonical definitions live in `src/config/permissions.ts`.

| Permission | Description |
| --- | --- |
| `users:read` / `users:manage` | View / create, edit, suspend users and roles |
| `leads:read` | View leads (scoped) |
| `leads:write` | Create/edit leads, notes, statuses |
| `leads:assign` | Assign/reassign leads |
| `leads:convert` | Convert lead to customer |
| `leads:export` | Export lead data |
| `privacy:manage` | Privacy access export, correction support, consent withdrawal, anonymising deletion |
| `customers:read` / `customers:write` | Customer records |
| `pipeline:read` / `pipeline:write` | Pipeline stages and moves |
| `followups:read` / `followups:write` | Follow-up tasks |
| `appointments:read` / `appointments:write` | Appointments |
| `products:read` / `products:write` / `products:publish` | Product catalogue |
| `brands:read` / `brands:write` | Brands |
| `categories:read` / `categories:write` | Categories |
| `locations:read` / `locations:write` / `locations:publish` | Location pages |
| `blog:read` / `blog:write` / `blog:publish` | Blog |
| `pages:read` / `pages:write` / `pages:publish` | Static/legal pages |
| `media:read` / `media:write` | Media library |
| `keywords:read` / `keywords:write` | Keyword inventory |
| `seo:read` / `seo:write` | SEO metadata overrides |
| `gsc:view` | Search Console insights |
| `ai:use` | Use AI assistant |
| `content:review` | Approve medical/commercial claims |
| `analytics:read` | Dashboards and reports |
| `analytics:export` | CSV and Excel exports |
| `settings:read` / `settings:write` | Settings and integration status |
| `audit:read` | Audit log viewer |

---

## 4. Role → permission matrix

● = allowed, ○ = denied. Data scoping (own/team/all) is applied separately in §5.

| Permission | super_admin | seo_manager | content_editor | sales_manager | sales_executive | audiologist_reviewer |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| `users:read` | ● | ○ | ○ | ○ | ○ | ○ |
| `users:manage` | ● | ○ | ○ | ○ | ○ | ○ |
| `leads:read` | ● | ○ | ○ | ● | ● | ○ |
| `leads:write` | ● | ○ | ○ | ● | ● | ○ |
| `leads:assign` | ● | ○ | ○ | ● | ○ | ○ |
| `leads:convert` | ● | ○ | ○ | ● | ● | ○ |
| `leads:export` | ● | ○ | ○ | ● | ○ | ○ |
| `customers:read` | ● | ○ | ○ | ● | ● | ○ |
| `customers:write` | ● | ○ | ○ | ● | ● | ○ |
| `pipeline:read` | ● | ○ | ○ | ● | ● | ○ |
| `pipeline:write` | ● | ○ | ○ | ● | ○ | ○ |
| `followups:read` | ● | ○ | ○ | ● | ● | ○ |
| `followups:write` | ● | ○ | ○ | ● | ● | ○ |
| `appointments:read` | ● | ○ | ○ | ● | ● | ● |
| `appointments:write` | ● | ○ | ○ | ● | ● | ○ |
| `products:read` | ● | ● | ● | ○ | ○ | ● |
| `products:write` | ● | ○ | ● | ○ | ○ | ○ |
| `products:publish` | ● | ○ | ○ | ○ | ○ | ● |
| `brands:read` | ● | ● | ● | ○ | ○ | ● |
| `brands:write` | ● | ○ | ● | ○ | ○ | ○ |
| `categories:read` | ● | ● | ● | ○ | ○ | ● |
| `categories:write` | ● | ○ | ● | ○ | ○ | ○ |
| `locations:read` | ● | ● | ● | ○ | ○ | ● |
| `locations:write` | ● | ○ | ● | ○ | ○ | ○ |
| `locations:publish` | ● | ● | ○ | ○ | ○ | ● |
| `blog:read` | ● | ● | ● | ○ | ○ | ● |
| `blog:write` | ● | ● | ● | ○ | ○ | ○ |
| `blog:publish` | ● | ● | ○ | ○ | ○ | ● |
| `pages:read` | ● | ● | ● | ○ | ○ | ● |
| `pages:write` | ● | ○ | ● | ○ | ○ | ○ |
| `pages:publish` | ● | ● | ○ | ○ | ○ | ● |
| `media:read` | ● | ● | ● | ○ | ○ | ● |
| `media:write` | ● | ● | ● | ○ | ○ | ○ |
| `keywords:read` | ● | ● | ● | ○ | ○ | ○ |
| `keywords:write` | ● | ● | ○ | ○ | ○ | ○ |
| `seo:read` | ● | ● | ● | ○ | ○ | ○ |
| `seo:write` | ● | ● | ○ | ○ | ○ | ○ |
| `gsc:view` | ● | ● | ○ | ○ | ○ | ○ |
| `ai:use` | ● | ● | ● | ○ | ○ | ○ |
| `content:review` | ● | ○ | ○ | ○ | ○ | ● |
| `analytics:read` | ● | ● | ○ | ● | ○ | ○ |
| `analytics:export` | ● | ● | ○ | ● | ○ | ○ |
| `settings:read` | ● | ● | ○ | ● | ○ | ○ |
| `settings:write` | ● | ○ | ○ | ○ | ○ | ○ |
| `audit:read` | ● | ○ | ○ | ○ | ○ | ○ |

> `content:review` is mandatory before any medical/commercial claim or product spec is published, regardless of publish permission. `seo_manager` may publish non-medical SEO content; the reviewer is required for medical/claim content.

---

## 5. Data scoping

Permissions answer "can this role do X". Scoping answers "on which rows".

| Resource | Scope rule |
| --- | --- |
| `leads`, `customers`, `followups`, `appointments` | `sales_executive` → assigned to self only. `sales_manager`, `super_admin` → all. Others → no access. |
| `users` | `super_admin` only. A user may read their own profile. |
| Content (`products/brands/categories/locations/blog/pages`) | Editors/managers/reviewers work on all content; publish gates apply. |
| `audit`, `settings` | `super_admin` (audit read and settings write). |

Scoping is enforced in the **service query**, never only in the UI. A service that returns a list must apply the requester's scope filter before returning rows.

---

## 6. Authentication

### Login

1. Login form posts a Server Action.
2. Rate limit by IP + email; generic failure message.
3. Normalise email (lowercase, trim) and look up the user.
4. Verify password with scrypt and constant-time comparison.
5. Check `status`, `locked_until`, and `failed_login_count`.
6. On success: reset failed count, set `last_login_at`, issue session, audit success.
7. On failure: increment failed count, lock after threshold, audit failure.

### Password hashing

- scrypt with per-user salt, stored as `scrypt$N$r$p$salt$hash`.
- Never log or export hashes.
- Password change increments `session_version` to revoke other sessions.

### Session cookie

- Signed, `HttpOnly`, `Secure` in production, `SameSite=Lax`.
- Claims: `sub` (user id), `sv` (session version), `jti`, `iat`, `exp`.
- Short lifetime with rolling renewal; absolute cap enforced.
- Logout adds `jti` to a denylist until expiry and clears the cookie.
- Every admin page/action re-verifies the token and checks `sv` against the user record.

### Lockout

- Temporary lockout after N failed attempts within a window (configurable).
- Lockout and failure counters are per-user and audited.

---

## 7. Authorisation enforcement

- `requirePermission(permission)` runs in the admin layout **and** in every server action / route handler that mutates or reads protected data.
- Data-scoped permissions pass a scope object into the service (`{ userId, role }`) and the query applies it.
- UI hiding is cosmetic only. Tests assert that a direct service call with insufficient permission throws.
- Public lead endpoint uses no session; it is rate-limited, origin-checked and validated.

---

## 8. CSRF and origin checks

- Server Actions rely on Next.js origin/host checks; do not disable them.
- Public JSON endpoints explicitly validate `Origin`/`Host` against the configured app URL.
- State-changing endpoints require `POST` and reject unexpected content types.
- Signed/expiring tokens are used for private media downloads; no guessable URLs.

---

## 9. Input validation

- Zod schemas at every boundary: forms, server actions, route handlers, env.
- Public enquiry: name length/charset, Indian mobile `[6-9]\d{9}`, consent boolean `true`.
- Reject oversized bodies and unknown fields (`.strict()` where appropriate).
- Sanitise/escape any rendered user content; never trust `dangerouslySetInnerHTML` with user input.
- Validate pagination, sort and filter params against allowlists.

---

## 10. Abuse protection

- Rate limiting on `/api/leads` by IP and by normalised mobile; on login by IP + email.
- Honeypot field, minimum completion time, optional Cloudflare Turnstile.
- Duplicate/idempotency handling returns a generic success; never reveal whether a lead exists.
- Body-size caps and request timeouts.

---

## 11. Secrets and configuration

- All secrets via env vars validated by `src/config/env.ts`.
- `.env*` git-ignored except `.env.example` (placeholders only).
- Server-only modules import `server-only` to prevent client bundling.
- Rotate service-account keys and session secret on a schedule and on suspected compromise.

See [`environment.md`](./environment.md) for the variable list.

---

## 12. Audit logging

- Append-only `AuditLogs` worksheet.
- Events: login success/failure, logout, user create/edit/suspend, role change, lead create/edit/assign/convert, export, content publish/unpublish, settings change, AI job, media upload/delete.
- Each event: actor id, action, entity type/id, timestamp, request id, IP (hashed or truncated), redacted metadata.
- Never store passwords, tokens, full PII payloads or secrets in audit metadata.

---

## 13. Security headers

Set in the Next.js config / proxy layer:

- `Strict-Transport-Security` (production),
- `X-Content-Type-Options: nosniff`,
- `Referrer-Policy: strict-origin-when-cross-origin`,
- `Permissions-Policy` disabling unused features,
- frame denial for admin (`X-Frame-Options`/CSP),
- `noindex` for all admin and thank-you routes.

---

## 14. Uploads and media

- Server-generated object keys; never trust client filenames.
- MIME type and size allowlist; scan/reject unexpected types.
- Public bucket for marketing images; private bucket for documents/backups.
- Private downloads via short-lived signed URLs gated by permission.
- Store only metadata + key in `Media`; no public ACL on private objects.

---

## 15. PII and compliance (DPDP Act 2023)

- Collect only what is needed: name, mobile, consent, optional message.
- Store consent text version and timestamp as evidence.
- Provide deletion/anonymisation workflow for data-subject requests (documented in [`operations.md`](./operations.md)).
- Redact PII in logs; never send customer PII to AI providers.
- Define retention periods for leads, customers, audit logs and backups (owner to confirm).
