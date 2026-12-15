import "server-only";

import { getServerEnv, type ServerEnv } from "@/config/env";
import type { Role } from "@/config/permissions";
import { recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { verifyPassword } from "@/lib/auth/password";
import {
  createSessionToken,
  sessionCookieOptions,
  type SessionCookieOptions,
} from "@/lib/auth/session";
import { NotFoundError } from "@/lib/errors";
import { logger } from "@/lib/logging";
import {
  createUsersRepository,
  findByEmail,
  type UserRow,
} from "@/lib/google-sheets/users";
import type { SheetRepository } from "@/lib/google-sheets/repository";

/**
 * Staff authentication. Lockout counters are stored on the user row and are
 * updated on both success and failure. The function always returns the same
 * generic failure to the caller.
 */

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
// Valid-format scrypt hash used only to spend comparable time for unknown or
// inactive accounts. It is not a credential for any account.
const DUMMY_PASSWORD_HASH =
  "scrypt$16384$8$1$MDEyMzQ1Njc4OWFiY2RlZg==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

export interface AuthDeps {
  users?: SheetRepository<UserRow>;
  audits?: AuditRepository;
  env?: ServerEnv;
  now?: () => number;
}

export interface AuthenticatedStaff {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export type AuthenticateResult =
  | { ok: true; user: AuthenticatedStaff; token: string; cookie: SessionCookieOptions }
  | { ok: false; reason: "invalid" | "locked" | "unavailable" };

function minutesFromNow(nowMs: number, minutes: number): string {
  return new Date(nowMs + minutes * 60 * 1000).toISOString();
}

function isLocked(user: UserRow, nowMs: number): boolean {
  if (!user.locked_until) return false;
  const lockedUntil = Date.parse(user.locked_until);
  return Number.isFinite(lockedUntil) && lockedUntil > nowMs;
}

async function registerFailure(
  users: SheetRepository<UserRow>,
  user: UserRow,
  nowMs: number,
): Promise<void> {
  const failed = Number(user.failed_login_count ?? 0) + 1;
  const patch: Partial<UserRow> = {
    failed_login_count: failed,
    updated_at: new Date(nowMs).toISOString(),
    updated_by: "system",
  };
  if (failed >= MAX_FAILED_ATTEMPTS) {
    patch.locked_until = minutesFromNow(nowMs, LOCKOUT_MINUTES);
  }
  try {
    await users.update(user.user_id, patch);
  } catch (error) {
    logger.warn("Failed to record login failure", {
      userId: user.user_id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function registerSuccess(
  users: SheetRepository<UserRow>,
  user: UserRow,
  nowMs: number,
): Promise<void> {
  try {
    await users.update(user.user_id, {
      failed_login_count: 0,
      locked_until: "",
      last_login_at: new Date(nowMs).toISOString(),
      updated_at: new Date(nowMs).toISOString(),
      updated_by: "system",
    });
  } catch (error) {
    logger.warn("Failed to record login success", {
      userId: user.user_id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function authenticateStaff(
  email: string,
  password: string,
  deps: AuthDeps = {},
): Promise<AuthenticateResult> {
  let env: ServerEnv;
  try {
    env = deps.env ?? getServerEnv();
  } catch {
    return { ok: false, reason: "unavailable" };
  }

  const users = deps.users ?? createUsersRepository();
  const nowMs = deps.now?.() ?? Date.now();
  const audit = (event: Parameters<typeof recordAuditEvent>[0]) =>
    recordAuditEvent(event, { repository: deps.audits, now: deps.now });

  let user: UserRow | undefined;
  try {
    user = await findByEmail(users, email);
  } catch (error) {
    logger.error("User lookup failed during login", {
      error: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, reason: "unavailable" };
  }

  if (!user || user.status !== "active") {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    await audit({
      action: "auth.login_failure",
      summary: "Login failed",
      outcome: "failure",
      errorCode: "INVALID_CREDENTIALS",
      details: { reason: "invalid_credentials" },
    });
    return { ok: false, reason: "invalid" };
  }

  if (isLocked(user, nowMs)) {
    await audit({
      actor: { id: user.user_id, role: user.role as Role, email: user.email },
      action: "auth.login_failure",
      entityType: "user",
      entityId: user.user_id,
      summary: "Login rejected because account is locked",
      outcome: "failure",
      errorCode: "ACCOUNT_LOCKED",
      details: { reason: "locked" },
    });
    return { ok: false, reason: "locked" };
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    await registerFailure(users, user, nowMs);
    await audit({
      actor: { id: user.user_id, role: user.role as Role, email: user.email },
      action: "auth.login_failure",
      entityType: "user",
      entityId: user.user_id,
      summary: "Login failed",
      outcome: "failure",
      errorCode: "INVALID_CREDENTIALS",
      details: { reason: "invalid_credentials" },
    });
    return { ok: false, reason: "invalid" };
  }

  await registerSuccess(users, user, nowMs);
  await audit({
    actor: { id: user.user_id, role: user.role as Role, email: user.email },
    action: "auth.login_success",
    entityType: "user",
    entityId: user.user_id,
    summary: "Login succeeded",
  });

  const session = createSessionToken(
    {
      sub: user.user_id,
      sv: Number(user.session_version ?? 0),
      ttlSeconds: env.SESSION_TTL_SECONDS,
      now: nowMs,
    },
    env.SESSION_SECRET,
  );

  return {
    ok: true,
    user: {
      id: user.user_id,
      name: user.name,
      email: user.email,
      role: user.role as Role,
    },
    token: session.token,
    cookie: sessionCookieOptions(
      env.NODE_ENV === "production" || env.APP_URL.startsWith("https://"),
      env.SESSION_TTL_SECONDS,
    ),
  };
}

export async function loadStaffUser(userId: string): Promise<AuthenticatedStaff> {
  const user = await createUsersRepository().findById(userId);
  if (!user) throw new NotFoundError("User not found");
  return {
    id: user.user_id,
    name: user.name,
    email: user.email,
    role: user.role as Role,
  };
}
