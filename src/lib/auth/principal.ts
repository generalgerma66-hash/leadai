import "server-only";

import type { Role } from "@/config/permissions";
import { getServerEnv } from "@/config/env";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

import { can, type Principal } from "./guards";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./session";

/**
 * Resolves the authenticated principal for a request from the signed session
 * cookie, then re-checks the user record for status and session version.
 *
 * The user lookup is injectable so routes can be tested without Sheets; the
 * default reads the `Users` worksheet.
 */

export interface AuthenticatedUser extends Principal {
  email?: string;
}

export interface SessionUserRecord {
  id: string;
  role: Role;
  status: string;
  sessionVersion: number;
  email?: string;
}

export type SessionUserLookup = (userId: string) => Promise<SessionUserRecord | undefined>;

export interface ResolvePrincipalOptions {
  secret?: string;
  lookup?: SessionUserLookup;
  now?: number;
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator);
    if (key !== name) continue;
    const raw = trimmed.slice(separator + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

async function defaultLookup(userId: string): Promise<SessionUserRecord | undefined> {
  const { createUsersRepository } = await import("@/lib/google-sheets/users");
  const user = await createUsersRepository().findById(userId);
  if (!user) return undefined;
  return {
    id: user.user_id,
    role: user.role as Role,
    status: user.status,
    sessionVersion: Number(user.session_version ?? 0),
    email: user.email,
  };
}

export async function resolvePrincipal(
  request: Request,
  options: ResolvePrincipalOptions = {},
): Promise<AuthenticatedUser> {
  const token = readCookie(request, SESSION_COOKIE_NAME);
  if (!token) {
    throw new UnauthorizedError();
  }

  const secret = options.secret ?? getServerEnv().SESSION_SECRET;
  const claims = verifySessionToken(token, secret, options.now);

  const lookup = options.lookup ?? defaultLookup;
  const user = await lookup(claims.sub);
  if (!user || user.status !== "active") {
    throw new UnauthorizedError();
  }
  if (Number(user.sessionVersion) !== claims.sv) {
    throw new UnauthorizedError("Session revoked");
  }

  return { id: user.id, role: user.role, ...(user.email ? { email: user.email } : {}) };
}

export function requirePermission(principal: Principal, permission: Parameters<typeof can>[1]): void {
  if (!can(principal, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
}
