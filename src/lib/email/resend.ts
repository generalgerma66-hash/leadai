import "server-only";

import { tryGetServerEnv, type ServerEnv } from "@/config/env";
import { logger } from "@/lib/logging";

/**
 * Transactional email sender (Resend HTTP API).
 *
 * This is intentionally small and provider-specific: returns `false` when
 * email is not configured or delivery fails so callers can fall back to an
 * admin-assisted process instead of pretending a message was sent.
 */

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export type SendEmail = (input: SendEmailInput) => Promise<boolean>;

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function createResendSender(
  env: ServerEnv | null = tryGetServerEnv(),
  fetcher: typeof fetch = fetch,
): SendEmail {
  return async ({ to, subject, text, html }) => {
    if (!env || env.EMAIL_PROVIDER !== "resend" || !env.EMAIL_API_KEY || !env.EMAIL_FROM) {
      return false;
    }
    try {
      const response = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.EMAIL_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [to],
          subject,
          text,
          ...(html ? { html } : {}),
        }),
        cache: "no-store",
      });
      if (!response.ok) {
        logger.warn("Password reset email delivery failed", { status: response.status });
        return false;
      }
      return true;
    } catch (error) {
      logger.warn("Password reset email delivery failed", {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  };
}

export const sendEmailWithResend: SendEmail = (input) => createResendSender()(input);
