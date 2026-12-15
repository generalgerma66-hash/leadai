import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { tryGetServerEnv, type ServerEnv } from "@/config/env";
import { assertPermission, type Principal } from "@/lib/auth/guards";
import { hashPassword } from "@/lib/auth/password";
import { hashIpAddress, recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  createPasswordResetTokensRepository,
  type PasswordResetTokenRow,
} from "@/lib/google-sheets/password-reset-tokens";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { createUsersRepository, findByEmail, type UserRow } from "@/lib/google-sheets/users";
import { escapeHtml, sendEmailWithResend, type SendEmail } from "@/lib/email/resend";
import { createId } from "@/lib/utils/id";

/**
 * Secure password reset.
 *
 * Plaintext tokens are never stored: only their SHA-256 hashes are persisted,
 * with a short expiry and single-use semantics. A completed reset increments
 * `session_version`, revoking every existing session for that user.
 */

export interface PasswordResetDeps {
  users?: SheetRepository<UserRow>;
  tokens?: SheetRepository<PasswordResetTokenRow>;
  audits?: AuditRepository;
  sendEmail?: SendEmail;
  env?: ServerEnv | null;
  now?: () => number;
}

export interface PasswordResetRequestResult {
  requested: true;
  delivered: boolean;
}

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function resolveDeps(deps: PasswordResetDeps) {
  return {
    users: deps.users ?? createUsersRepository(),
    tokens: deps.tokens ?? createPasswordResetTokensRepository(),
    audits: deps.audits,
    sendEmail: deps.sendEmail ?? sendEmailWithResend,
    env: deps.env === undefined ? tryGetServerEnv() : deps.env,
    now: deps.now ?? Date.now,
  };
}

async function invalidateOutstanding(
  tokens: SheetRepository<PasswordResetTokenRow>,
  userId: string,
  nowIso: string,
): Promise<void> {
  const rows = await tokens.list();
  for (const row of rows) {
    if (row.user_id === userId && !row.used_at) {
      await tokens.update(row.reset_id, { used_at: nowIso });
    }
  }
}

async function createToken(
  user: UserRow,
  requestedBy: string,
  ip: string | undefined,
  deps: ReturnType<typeof resolveDeps>,
): Promise<{ token: string; expiresAt: string }> {
  const nowMs = deps.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMinutes = deps.env?.PASSWORD_RESET_TTL_MINUTES ?? 30;
  const expiresAt = new Date(nowMs + ttlMinutes * 60_000).toISOString();
  await invalidateOutstanding(deps.tokens, user.user_id, nowIso);
  const token = randomBytes(32).toString("base64url");
  await deps.tokens.create({
    reset_id: createId("RST"),
    user_id: user.user_id,
    token_hash: hashResetToken(token),
    expires_at: expiresAt,
    requested_by: requestedBy,
    created_at: nowIso,
    ip_hash: hashIpAddress(ip, deps.env?.SESSION_SECRET),
  });
  return { token, expiresAt };
}

async function markTokenUsed(
  tokens: SheetRepository<PasswordResetTokenRow>,
  resetId: string,
  nowIso: string,
): Promise<void> {
  await tokens.update(resetId, { used_at: nowIso });
}

async function findUsableToken(
  tokens: SheetRepository<PasswordResetTokenRow>,
  token: string,
  nowMs: number,
): Promise<PasswordResetTokenRow | undefined> {
  if (!token || token.length < 20 || token.length > 200) return undefined;
  const hash = hashResetToken(token);
  const rows = await tokens.list();
  return rows.find((row) => {
    if (row.token_hash !== hash || row.used_at) return false;
    const expires = Date.parse(row.expires_at);
    return Number.isFinite(expires) && expires > nowMs;
  });
}

function resetUrl(env: ServerEnv | null, token: string): string {
  const base = env?.APP_URL.replace(/\/+$/, "") ?? "";
  return `${base}/reset-password?token=${encodeURIComponent(token)}`;
}

export async function requestPasswordReset(
  email: string,
  context: { ip?: string; userAgent?: string; requestId?: string } = {},
  deps: PasswordResetDeps = {},
): Promise<PasswordResetRequestResult> {
  const resolved = resolveDeps(deps);
  const normalizedEmail = email.trim().toLowerCase();
  const user = normalizedEmail ? await findByEmail(resolved.users, normalizedEmail).catch(() => undefined) : undefined;

  if (!user || user.status !== "active") {
    return { requested: true, delivered: false };
  }

  const { token } = await createToken(user, "self_service", context.ip, resolved);
  const link = resetUrl(resolved.env, token);
  const firstName = escapeHtml(user.name.split(" ")[0] ?? "there");
  const delivered = await resolved.sendEmail({
    to: user.email,
    subject: "Reset your HearLead AI password",
    text: `Hello ${firstName},\n\nUse this link within 30 minutes to choose a new HearLead AI password:\n${link}\n\nIf you did not request this, ignore this email.`,
    html: `<p>Hello ${firstName},</p><p>Use this link within 30 minutes to choose a new HearLead AI password:</p><p><a href="${escapeHtml(link)}">Reset password</a></p><p>If you did not request this, ignore this email.</p>`,
  });

  if (!delivered) {
    const rows = await resolved.tokens.list();
    const row = rows.find((item) => item.token_hash === hashResetToken(token));
    if (row) await markTokenUsed(resolved.tokens, row.reset_id, new Date(resolved.now()).toISOString());
  }

  await recordAuditEvent(
    {
      actor: { id: user.user_id, role: user.role as Principal["role"], email: user.email },
      action: "auth.password_reset_requested",
      entityType: "user",
      entityId: user.user_id,
      summary: delivered ? "Password reset email sent" : "Password reset requested but email delivery unavailable",
      outcome: delivered ? "success" : "failure",
      errorCode: delivered ? undefined : "EMAIL_UNAVAILABLE",
      requestId: context.requestId,
      ip: context.ip,
      userAgent: context.userAgent,
    },
    { repository: resolved.audits, now: resolved.now },
  );

  return { requested: true, delivered };
}

/**
 * Admin-assisted issuance for deployments without email delivery. The returned
 * link is for one-time, out-of-band delivery by the administrator; it must not
 * be stored or logged by the caller.
 */
export async function issuePasswordResetLink(
  principal: Principal,
  userId: string,
  deps: PasswordResetDeps = {},
  context: { ip?: string; userAgent?: string; requestId?: string } = {},
): Promise<{ url: string; expiresAt: string }> {
  assertPermission(principal, "users:manage");
  const resolved = resolveDeps(deps);
  const user = await resolved.users.findById(userId);
  if (!user || user.status !== "active" || user.archived_at) {
    throw new NotFoundError("Active user not found");
  }
  const { token, expiresAt } = await createToken(user, principal.id, context.ip, resolved);
  await recordAuditEvent(
    {
      actor: principal,
      action: "auth.password_reset_issued",
      entityType: "user",
      entityId: user.user_id,
      summary: "Password reset link issued by administrator",
      requestId: context.requestId,
      ip: context.ip,
      userAgent: context.userAgent,
    },
    { repository: resolved.audits, now: resolved.now },
  );
  return { url: resetUrl(resolved.env, token), expiresAt };
}

export async function getPasswordResetUserId(
  token: string,
  deps: PasswordResetDeps = {},
): Promise<string | undefined> {
  const resolved = resolveDeps(deps);
  const row = await findUsableToken(resolved.tokens, token, resolved.now());
  return row?.user_id;
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string,
  deps: PasswordResetDeps = {},
  context: { ip?: string; userAgent?: string; requestId?: string } = {},
): Promise<{ userId: string }> {
  const resolved = resolveDeps(deps);
  const nowMs = resolved.now();
  const row = await findUsableToken(resolved.tokens, token, nowMs);
  if (!row) throw new ValidationError("This password reset link is invalid or has expired");

  const user = await resolved.users.findById(row.user_id);
  if (!user || user.status !== "active" || user.archived_at) {
    throw new ValidationError("This password reset link is invalid or has expired");
  }

  const passwordHash = await hashPassword(newPassword);
  const nowIso = new Date(nowMs).toISOString();
  await resolved.users.update(user.user_id, {
    password_hash: passwordHash,
    password_changed_at: nowIso,
    session_version: Number(user.session_version ?? 0) + 1,
    failed_login_count: 0,
    locked_until: "",
    updated_at: nowIso,
    updated_by: "password_reset",
  });
  await markTokenUsed(resolved.tokens, row.reset_id, nowIso);
  await recordAuditEvent(
    {
      actor: { id: user.user_id, role: user.role as Principal["role"], email: user.email },
      action: "auth.password_reset_completed",
      entityType: "user",
      entityId: user.user_id,
      summary: "Password reset completed and existing sessions revoked",
      requestId: context.requestId,
      ip: context.ip,
      userAgent: context.userAgent,
    },
    { repository: resolved.audits, now: resolved.now },
  );
  return { userId: user.user_id };
}
