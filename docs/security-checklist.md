# HearLead AI — Security Checklist

Review before every production release. “Implemented” means code exists and is covered by tests or a verifiable runtime check; items needing operator action are marked accordingly.

## Authentication and accounts

- [x] Passwords hashed with scrypt (per-user salt, timing-safe verify); plaintext never stored. Minimum 12 characters for new passwords.
- [x] Signed stateless sessions (`sub`, `sv`, `jti`, `iat`, `exp`) in HttpOnly cookies; `Secure` in production/HTTPS; `SameSite=Lax`; configurable TTL (`SESSION_TTL_SECONDS`, default 8h).
- [x] Every admin request re-checks user status and `session_version` against the Users worksheet; suspension/password change revokes sessions.
- [x] Logout revokes the token (`jti`) in-process and clears the cookie.
- [x] Login rate-limited by IP and email (hashed keys), generic failures, dummy-hash verification for unknown/inactive users, 5-attempt/15-minute DB lockout.
- [x] Password reset: SHA-256-hashed single-use tokens (30-min default), Resend email delivery when configured, super-admin-issued one-time link fallback, session revocation on completion, audit events.
- [x] Secure provisioning script (`scripts/create-admin.mjs`) generates a one-time password and stores only its hash; no admin credentials in source.
- [ ] Rotate `SESSION_SECRET`, service-account keys, Tigris keys, and provider keys on schedule and on suspicion of compromise. *(operator)*
- [ ] Confirm only intended super-admins exist; disable leavers promptly. *(operator)*

## Authorisation

- [x] Central permission matrix (`src/config/permissions.ts`); server-side `assertPermission`/scope checks in services, actions, and route handlers.
- [x] Row scoping: sales executives see only assigned leads/follow-ups/appointments; managers/super-admins see all authorised rows.
- [x] UI hiding is cosmetic only; direct service/API calls without permission fail.
- [x] Privacy operations require `privacy:manage`; exports require `leads:export`/`analytics:export`; audit viewing requires `audit:read` (super-admin).

## Application security

- [x] Zod validation at form, Server Action, API, and env boundaries; body-size caps (16KB JSON APIs; streamed multipart cap for uploads).
- [x] React output encoding by default; JSON-LD escapes `<`, `>`, `&`, and line separators; no user-driven `dangerouslySetInnerHTML` beyond escaped JSON-LD.
- [x] Security headers: CSP (frame-ancestors/object-src locked down, Turnstile allow-listed), HSTS in production, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, frame denial, powered-by disabled.
- [x] CSRF: Next.js Server Action protections plus explicit same-origin checks on authenticated mutating route handlers (upload, lead PATCH/activity, media DELETE); public lead POST origin-checked.
- [x] API rate limiting: leads (IP + mobile), login (IP + email), password reset (IP + email/token), uploads (per user).
- [x] Spam protection: honeypot, minimum form-completion time, optional Turnstile, idempotency keys, duplicate-window handling with generic success responses.
- [x] Upload validation: folder allow-list, size caps, magic-byte MIME sniffing (declared type must match bytes), random ULID object keys, private documents via signed URLs only.
- [x] Error sanitisation: `toErrorResponse` collapses unknown 5xx; provider errors are generic.
- [x] Log redaction: sensitive keys plus emails/Indian mobiles/bearer tokens in free text; long values truncated.
- [x] Credentials server-only via validated env; Sheets writes use `RAW`; private Tigris prefixes never public.
- [ ] Confirm the host sets request-size/timeouts at the edge as a second layer. *(operator)*
- [ ] Confirm backups prefix (`backups/`) has no public-read policy. *(operator)*

## Privacy (DPDP readiness)

Commencement (Notification G.S.R. 843(E), 13 Nov 2025; DPDP Rules G.S.R. 846(E)): definitions/Board provisions from **13 Nov 2025**; Consent Manager registration from **13 Nov 2026**; main Data Fiduciary duties, Data Principal rights, and penalties from **13 May 2027**. Build to the main-phase duties now; other IT/CERT-In duties may already apply. This checklist is operational, not legal advice.

- [x] Purpose-limited collection: name, mobile, consent record, optional city/message, technical abuse signals (hashed IP, user-agent, referrer/UTM).
- [x] Explicit consent checkbox bound to a versioned text (`2026-12-v1`), with server timestamp and `Consent_Logs` evidence.
- [x] Consent history visible on the lead record; withdrawal stops contact, cancels pending follow-ups, and is audited.
- [x] Correction via admin lead update; access export for authorised privacy staff; anonymising deletion (PII scrubbed, row archived, follow-ups cancelled) gated by `privacy:manage` and audited.
- [x] Retention policy published in the Privacy Notice (24-month inactivity review for unconverted enquiries, statutory periods for purchase/invoice records, 7-day idempotency keys, rolling backups).
- [x] Audit records retain minimal non-PII evidence (actor, action, entity, timestamp, outcome) without passwords/tokens/PII payloads.
- [ ] Business owner confirms retention periods, grievance officer/contact details, and whether the company is a Significant Data Fiduciary. *(operator/legal)*
- [ ] Schedule the retention review/anonymisation cadence and backup rotation; automate purge once volume justifies it. *(operator)*
- [ ] Confirm processor contracts (Google, Tigris, Resend, Cloudflare, OpenAI if enabled) and cross-border transfer position before launch. *(operator/legal)*

## Audit logging

- [x] Append-only `Audit_Logs` worksheet; best-effort recording that never blocks the primary operation.
- [x] Events: login success/failure/lockout, logout, password reset requested/issued/completed, user create/update/role/status/password changes, lead update/assign/convert/withdraw/export, privacy access/deletion, media upload/delete, blog approve/publish/unpublish, analytics export.
- [x] Viewer restricted to `audit:read` at `/admin/audit-logs`; the list service enforces it server-side.
- [ ] Monitor audit-write failures (logger warnings) as an operational alert. *(operator)*

## Known residual risks

- Process-local rate limits/session denylist/caches require a shared store before horizontal scaling.
- Google Sheets quota/consistency ceilings; back up daily and test restore.
- No automated retention purge is bundled; schedule retention reviews and the notification/backup cron endpoints externally.
- A CSP without nonces uses `unsafe-inline` for scripts/styles required by the framework; keep third-party scripts allow-listed and review any new tag before adding it.
