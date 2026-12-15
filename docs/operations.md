# HearLead AI — Operations Runbook

**Status:** Proposed for approval  
**Last updated:** 12 December 2026  
**Companion docs:** [`architecture.md`](./architecture.md), [`google-sheets-schema.md`](./google-sheets-schema.md), [`security-rbac.md`](./security-rbac.md), [`environment.md`](./environment.md)

---

## 1. Runtime topology

```text
Internet -> reverse proxy / CDN (TLS, HSTS, rate limits)
         -> Node.js running `next start` (single instance initially)
              - Next.js server + ISR cache on persistent disk
              - in-memory rate limiter and short-TTL user cache
         -> Google Sheets / Tigris / OpenAI / Search Console / email
```

- Node.js 22 LTS recommended; 20.9+ minimum.
- A persistent disk is required for ISR output and predictable restarts.
- Single instance until rate limiting and cache move to shared infrastructure.
- Cron is triggered by the host scheduler calling authenticated routes.

---

## 2. Health and monitoring

### Health endpoint

`GET /api/health` returns JSON with no secrets or PII:

```json
{ "status": "ok", "uptimeSeconds": 1234, "checks": { "env": "ok", "sheets": "ok", "storage": "ok" } }
```

- `200` when the app can serve traffic; dependency checks may be reported as `degraded`.
- Never include tokens, spreadsheet IDs or credentials.

### Alerts to configure

| Signal | Threshold | Action |
| --- | --- | --- |
| Sheets API 429 | Any sustained burst | Back off; check cache effectiveness |
| Failed lead writes | > 0 in 15 min | Page on-call; check quota/credentials |
| Dead notifications | `status=dead` count rising | Inspect outbox, email provider |
| Cron job failure | Any failed run | Inspect `SystemJobs`, logs |
| Error rate | Elevated 5xx | Inspect logs by request id |
| Disk usage | > 80% | Expand or clean ISR cache |

---

## 3. Quotas and limits

Google Sheets (verified practical limits):

- Reads: 300/min/project, **60/min/user** (service account = 1 user).
- Writes: 300/min/project, **60/min/user**.
- A batch request counts as one API request.
- Spreadsheet ~20M cells / 100 MB; performance degrades earlier.

Operational rules:

- Cache all public reads; never read Sheets per visitor.
- Batch reads/writes; avoid read-modify-write loops.
- Outbox for notifications and non-critical side effects.
- Exponential backoff with jitter on 429/5xx.

If sustained volume approaches the 60 writes/min ceiling, plan migration of operational data to PostgreSQL while keeping Sheets as an export/reporting mirror.

---

## 4. Schedules (cron)

All cron routes require `Authorization: Bearer $CRON_SECRET`.

| Route | Cadence | Purpose |
| --- | --- | --- |
| `/api/cron/notifications` | every 5 min | Retry notification outbox |
| `/api/cron/reminders` | every 15 min | Follow-up and appointment reminders |
| `/api/cron/backup` | daily | Export sheets to private Tigris |
| `/api/cron/gsc-sync` | daily/hourly | Optional keyword position refresh |

Each run writes a `SystemJobs` row (status, counts, duration, error summary).

---

## 5. Backup and restore

### Backup

- Daily export of each worksheet to the **private** Tigris bucket (timestamped).
- Google Drive version history is a secondary safety net, not the primary backup.
- Backups are encrypted at rest by the storage provider; access is restricted to server credentials.

### Restore drill (run at least quarterly, and before launch)

1. Provision a staging spreadsheet.
2. Restore the latest export into staging.
3. Point a staging deployment at the staging spreadsheet.
4. Verify headers, counts and a sample of records.
5. Run read/write smoke tests.
6. Record the drill outcome and time-to-restore.

Documented, tested restore is a launch gate.

---

## 6. Common incidents

### Lead capture failing

1. Check `/api/health` and recent logs for `POST /api/leads`.
2. If Sheets 429/quota: confirm caching is active; pause non-critical writes; retry later.
3. If credentials invalid: rotate/repair the service account; redeploy env.
4. Maintain a verified fallback (phone/email) so visitors are never silently dropped.

### Sheets errors / header mismatch

1. The app fails closed with a clear message when headers differ.
2. Re-run the bootstrap/verify script against the correct spreadsheet.
3. Never edit production worksheets manually; if unavoidable, re-verify headers after.

### Failed notifications

1. Inspect `Notifications` for `failed`/`dead` rows.
2. Check email provider status and credentials.
3. Fix cause, reset to `pending`, let cron retry.
4. If content is stale, decide whether to resend manually.

### Login/lockout issues

1. Verify user `status` and `locked_until`.
2. Super admin can reset lockout and failed counters.
3. Password reset increments `session_version` and revokes sessions.

### Quota or cost surprise (AI)

1. Check `AiJobs` for per-user and total usage.
2. Adjust per-user daily quota and budget caps.
3. Rotate the provider key if abuse is suspected.

---

## 7. Data subject requests (DPDP Act 2023)

- **Access:** locate the lead/customer by normalised mobile; export their record and activity.
- **Correction:** update via admin with audit entry.
- **Deletion/anonymisation:** soft-delete plus anonymise PII fields (name, mobile) while retaining non-PII aggregates needed for audit; document what is retained and why.
- **Consent:** store consent text version + timestamp; honour withdrawal by stopping contact and recording the withdrawal.
- Log every request and action in `AuditLogs`.
- Retention periods are pending owner confirmation; apply once decided.

---

## 8. Deployment checklist

- [ ] Env vars set and validated (see [`environment.md`](./environment.md)).
- [ ] Worksheet headers verified against schema.
- [ ] Service account has Editor access; Sheets API enabled.
- [ ] Tigris bucket exists (see [`storage-tigris.md`](./storage-tigris.md)); credentials valid.
- [ ] Search Console service account added as read-only user.
- [ ] `CRON_SECRET` set; scheduled jobs configured.
- [ ] Security headers active; admin `noindex`.
- [ ] Backups scheduled; restore drill passed.
- [ ] `NEXT_PUBLIC_ALLOW_INDEXING` set per launch policy.
- [ ] Health endpoint reachable; alerts configured.

---

## 9. Rollback

- Deployments are immutable; keep the previous build artifact.
- Roll back by redeploying the previous artifact and its matching env.
- Because Sheets is the store, data changes are not rolled back by a deploy; use backups and audit for data recovery.
- After rollback, re-verify headers and a lead submission smoke test.

---

## 10. Logging and forensics

- Structured JSON logs with request ids; PII redacted.
- Audit events are separate, append-only and retained longer than application logs.
- Use request ids to correlate a visitor report, a log entry and an audit event.
- Never paste secrets or full PII into tickets or chat; reference ids instead.
