import { getServerEnv, type ServerEnv } from "@/config/env";
import { logger } from "@/lib/logging";
import { RateLimitError, toErrorResponse } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/rate-limit";
import { readLimitedText } from "@/lib/security/http";
import { createId } from "@/lib/utils/id";

import { resolvePrincipal } from "@/lib/auth/principal";

import { getClientIp, isAllowedOrigin } from "@/features/leads/http";
import { listLeads } from "@/features/leads/lead-admin.service";
import { leadListQuerySchema } from "@/features/leads/lead-admin.schema";
import { MIN_FORM_COMPLETION_MS, leadSubmissionSchema } from "@/features/leads/lead.schema";
import { submitLead } from "@/features/leads/lead.service";
import { verifyTurnstileToken } from "@/features/leads/turnstile";

const MAX_BODY_BYTES = 16 * 1024;const SUCCESS_MESSAGE = "Thank you. Our team will contact you shortly.";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function rateLimitResponse(error: RateLimitError) {
  const details = error.details as { retryAfterSeconds?: number } | undefined;
  const retryAfter = details?.retryAfterSeconds ?? 60;
  return json(
    { ok: false, message: "Too many requests. Please try again later." },
    429,
    { "retry-after": String(retryAfter) },
  );
}

async function parseBody(request: Request): Promise<Record<string, unknown> | null> {
  const contentType = request.headers.get("content-type") ?? "";
  const text = await readLimitedText(request, MAX_BODY_BYTES);
  if (text === null) return null;

  if (contentType.includes("application/json")) {
    try {
      return asRecord(JSON.parse(text || "{}"));
    } catch {
      return null;
    }
  }

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(text);
    const record: Record<string, unknown> = {};
    for (const [key, value] of params) record[key] = value;
    if (record.consent === "on" || record.consent === "true") record.consent = true;
    return record;
  }

  return null;
}

export async function POST(request: Request) {
  const requestId = createId("REQ");

  if (!isAllowedOrigin(request.headers.get("origin"), request.url)) {
    return json({ ok: false, message: "Request rejected." }, 403);
  }

  let env: ServerEnv;
  try {
    env = getServerEnv();
  } catch (error) {
    logger.error("Lead endpoint misconfigured", {
      requestId,
      error: error instanceof Error ? error.message : String(error),
    });
    return json({ ok: false, message: "This form is temporarily unavailable." }, 503);
  }

  const ip = getClientIp(request.headers);

  try {
    enforceRateLimit(`lead:ip:${ip ?? "unknown"}`, env.LEAD_RATE_LIMIT_PER_HOUR, 60 * 60 * 1_000);
  } catch (error) {
    if (error instanceof RateLimitError) return rateLimitResponse(error);
    throw error;
  }

  const body = await parseBody(request);
  if (!body) {
    return json({ ok: false, message: "Please try again." }, 400);
  }

  if (typeof body.honeypot === "string" && body.honeypot.trim().length > 0) {
    return json({ ok: true, message: SUCCESS_MESSAGE });
  }

  const elapsed = Number(body.elapsedMs);
  if (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < MIN_FORM_COMPLETION_MS) {
    return json({ ok: true, message: SUCCESS_MESSAGE });
  }

  const parsed = leadSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      {
        ok: false,
        message: "Please check the form and try again.",
        errors: parsed.error.flatten().fieldErrors,
      },
      400,
    );
  }

  const input = parsed.data;

  try {
    if (env.FEATURE_TURNSTILE) {
      const verified = await verifyTurnstileToken(input.turnstileToken, ip);
      if (!verified) {
        return json({ ok: false, message: "Verification failed. Please try again." }, 400);
      }
    }

    enforceRateLimit(`lead:mobile:${input.mobile}`, 3, 60 * 60 * 1_000);

    await submitLead(input, {
      requestId,
      ip,
      userAgent: request.headers.get("user-agent") ?? undefined,
      referrer: request.headers.get("referer") ?? undefined,
    });

    return json({ ok: true, message: SUCCESS_MESSAGE });
  } catch (error) {
    if (error instanceof RateLimitError) return rateLimitResponse(error);

    const mapped = toErrorResponse(error);
    logger.error("Lead submission failed", {
      requestId,
      status: mapped.status,
      code: mapped.body.error.code,
      error: error instanceof Error ? error.message : String(error),
    });

    if (mapped.status >= 500) {
      return json(
        {
          ok: false,
          message:
            "We could not submit your request right now. Please try again in a few minutes.",
        },
        503,
      );
    }

    return json({ ok: false, message: mapped.body.error.message }, mapped.status);
  }
}

/**
 * GET /api/leads
 *
 * Admin-only lead listing. Requires `leads:read`; sales executives only see
 * leads assigned to them (enforced in the service layer). Query parameters are
 * never logged because they may contain a mobile number.
 */
export async function GET(request: Request) {
  const requestId = createId("REQ");

  try {
    const principal = await resolvePrincipal(request);
    const url = new URL(request.url);
    const parsed = leadListQuerySchema.safeParse(Object.fromEntries(url.searchParams));

    if (!parsed.success) {
      return json(
        {
          ok: false,
          message: "Invalid query parameters.",
          errors: parsed.error.flatten().fieldErrors,
        },
        400,
      );
    }

    const result = await listLeads(principal, parsed.data);
    return json({
      ok: true,
      leads: result.items,
      pagination: {
        page: result.page,
        pageSize: result.pageSize,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (error) {
    const mapped = toErrorResponse(error);
    if (mapped.status >= 500) {
      logger.error("Lead list failed", {
        requestId,
        status: mapped.status,
        code: mapped.body.error.code,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return json({ ok: false, message: mapped.body.error.message }, mapped.status);
  }
}
