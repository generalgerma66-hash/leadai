"use server";

import { createHash } from "node:crypto";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { tryGetServerEnv } from "@/config/env";
import { recordAuditEvent } from "@/lib/audit";
import { logger } from "@/lib/logging";
import { RateLimitError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  revokeSession,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
  verifySessionToken,
} from "@/lib/auth/session";

import { authenticateStaff } from "./auth.service";
import { getSessionUser } from "./session.server";

export interface LoginState {
  error?: string;
}

const INVALID_MESSAGE = "Invalid email or password.";

function rateLimitKey(prefix: string, value: string): string {
  return `${prefix}:${createHash("sha256").update(value).digest("hex").slice(0, 32)}`;
}

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password." };
  }

  const headerStore = await headers();
  const ip =
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    headerStore.get("x-real-ip") ??
    "unknown";

  try {
    enforceRateLimit(rateLimitKey("login:ip", ip), 10, 10 * 60 * 1000);
    enforceRateLimit(rateLimitKey("login:user", email), 5, 10 * 60 * 1000);
  } catch (error) {
    if (error instanceof RateLimitError) {
      return { error: "Too many attempts. Please wait a few minutes and try again." };
    }
    throw error;
  }

  const result = await authenticateStaff(email, password);

  if (!result.ok) {
    logger.warn("Admin login failed", { reason: result.reason });
    if (result.reason === "locked") {
      return { error: "This account is temporarily locked. Try again later." };
    }
    if (result.reason === "unavailable") {
      return { error: "Sign-in is temporarily unavailable. Please try again shortly." };
    }
    return { error: INVALID_MESSAGE };
  }

  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, result.token, result.cookie);
  redirect("/admin");
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE_NAME)?.value;
  const env = tryGetServerEnv();
  const user = await getSessionUser().catch(() => null);

  if (token && env) {
    try {
      const claims = verifySessionToken(token, env.SESSION_SECRET);
      revokeSession(claims.jti, claims.exp);
    } catch {
      // Invalid/expired token: clearing the cookie below is sufficient.
    }
  }

  await recordAuditEvent({
    actor: user ? { id: user.id, role: user.role, email: user.email } : undefined,
    action: "auth.logout",
    entityType: "user",
    entityId: user?.id,
    summary: "Staff signed out",
  });

  const secure = env ? env.NODE_ENV === "production" || env.APP_URL.startsWith("https://") : false;
  store.set(SESSION_COOKIE_NAME, "", { ...sessionCookieOptions(secure), maxAge: 0 });
  redirect("/login?notice=Signed%20out");
}
