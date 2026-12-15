"use server";

import { createHash } from "node:crypto";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { RateLimitError, ValidationError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createId } from "@/lib/utils/id";

import { requireAdminUser } from "./session.server";
import {
  issuePasswordResetLink,
  requestPasswordReset,
  resetPasswordWithToken,
} from "./password-reset.service";

export interface ForgotPasswordState {
  message?: string;
  error?: string;
}

export interface ResetPasswordState {
  error?: string;
}

export interface IssueResetLinkState {
  link?: string;
  expiresAt?: string;
  error?: string;
}

function rateLimitKey(prefix: string, value: string): string {
  return `${prefix}:${createHash("sha256").update(value).digest("hex").slice(0, 32)}`;
}

async function requestContext() {
  const headerStore = await headers();
  return {
    ip:
      headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      headerStore.get("x-real-ip") ??
      "unknown",
    userAgent: headerStore.get("user-agent") ?? undefined,
    requestId: createId("REQ"),
  };
}

const RESET_MESSAGE =
  "If an account exists for that email, follow the password reset instructions. If you do not receive an email, contact a super admin.";

export async function forgotPasswordAction(
  _previous: ForgotPasswordState,
  formData: FormData,
): Promise<ForgotPasswordState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email || email.length > 200) {
    return { message: RESET_MESSAGE };
  }
  const context = await requestContext();
  try {
    enforceRateLimit(rateLimitKey("password-reset:ip", context.ip), 5, 10 * 60 * 1000);
    enforceRateLimit(rateLimitKey("password-reset:email", email.toLowerCase()), 3, 10 * 60 * 1000);
  } catch (error) {
    if (error instanceof RateLimitError) return { message: RESET_MESSAGE };
    throw error;
  }

  try {
    await requestPasswordReset(email, context);
  } catch {
    // Always use the same response shape to avoid account enumeration.
  }
  return { message: RESET_MESSAGE };
}

export async function resetPasswordAction(
  _previous: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "");

  if (password !== confirmation) {
    return { error: "Passwords do not match." };
  }
  if (password.length < 12) {
    return { error: "Password must be at least 12 characters." };
  }

  const context = await requestContext();
  try {
    enforceRateLimit(rateLimitKey("password-reset-submit:ip", context.ip), 10, 10 * 60 * 1000);
    enforceRateLimit(rateLimitKey("password-reset-submit:token", token), 5, 10 * 60 * 1000);
    await resetPasswordWithToken(token, password, {}, context);
  } catch (error) {
    if (error instanceof ValidationError) {
      return { error: error.message };
    }
    if (error instanceof RateLimitError) {
      return { error: "Too many attempts. Please wait a few minutes and try again." };
    }
    throw error;
  }

  redirect("/login?notice=Password%20updated.%20Please%20sign%20in.");
}

export async function issuePasswordResetLinkAction(
  _previous: IssueResetLinkState,
  formData: FormData,
): Promise<IssueResetLinkState> {
  const principal = await requireAdminUser();
  const userId = String(formData.get("userId") ?? "").trim();
  if (!userId) return { error: "User is required." };
  try {
    const context = await requestContext();
    const result = await issuePasswordResetLink(principal, userId, {}, context);
    return { link: result.url, expiresAt: result.expiresAt };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create a reset link." };
  }
}
