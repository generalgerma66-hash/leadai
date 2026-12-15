import "server-only";

import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getServerEnv } from "@/config/env";
import type { Permission, Role } from "@/config/permissions";
import { can, type Principal } from "@/lib/auth/guards";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { createUsersRepository } from "@/lib/google-sheets/users";

export interface SessionUser extends Principal {
  name: string;
  email: string;
  role: Role;
}

/**
 * Reads the signed session cookie, verifies it and re-checks the user record.
 * Returns null for any failure so callers can redirect instead of leaking why.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    // Session expiry is checked against the current time. Mark the read as
    // request-time so Cache Components never bakes `Date.now()` into a
    // prerendered shell (or a runtime prefetch).
    await io();

    const claims = verifySessionToken(token, getServerEnv().SESSION_SECRET);
    const user = await createUsersRepository().findById(claims.sub);
    if (!user || user.status !== "active") return null;
    if (Number(user.session_version ?? 0) !== claims.sv) return null;

    return {
      id: user.user_id,
      name: user.name,
      email: user.email,
      role: user.role as Role,
    };
  } catch {
    return null;
  }
}

export async function requireAdminUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export async function requirePagePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireAdminUser();
  if (!can(user, permission)) {
    redirect("/admin?error=You%20do%20not%20have%20access%20to%20that%20section");
  }
  return user;
}
