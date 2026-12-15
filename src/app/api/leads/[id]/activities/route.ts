import { resolvePrincipal } from "@/lib/auth/principal";
import { toErrorResponse } from "@/lib/errors";
import { logger } from "@/lib/logging";
import { assertSameOrigin, readLimitedText } from "@/lib/security/http";
import { createId } from "@/lib/utils/id";

import { addLeadActivity } from "@/features/leads/lead-admin.service";
import { leadActivityCreateSchema } from "@/features/leads/lead-admin.schema";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const MAX_BODY_BYTES = 16 * 1024;

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

async function resolveLeadId(context: RouteContext): Promise<string> {
  const { id } = await context.params;
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

async function parseJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  const text = await readLimitedText(request, MAX_BODY_BYTES);
  if (text === null) return null;
  try {
    const parsed = JSON.parse(text || "{}") as unknown;
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * POST /api/leads/[id]/activities — record an admin activity on a lead.
 * Requires `leads:write`; sales-executive scope is enforced in the service.
 */
export async function POST(request: Request, context: RouteContext) {
  const requestId = createId("REQ");

  try {
    assertSameOrigin(request);
    const leadId = await resolveLeadId(context);
    const body = await parseJsonBody(request);
    if (!body) {
      return json({ ok: false, message: "Please try again." }, 400);
    }

    const parsed = leadActivityCreateSchema.safeParse(body);
    if (!parsed.success) {
      return json(
        {
          ok: false,
          message: "Please check the request and try again.",
          errors: parsed.error.flatten().fieldErrors,
        },
        400,
      );
    }

    const principal = await resolvePrincipal(request);
    const activity = await addLeadActivity(principal, leadId, parsed.data);
    return json({ ok: true, activity }, 201);
  } catch (error) {
    const mapped = toErrorResponse(error);
    if (mapped.status >= 500) {
      logger.error("Lead activity creation failed", {
        requestId,
        status: mapped.status,
        code: mapped.body.error.code,
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return json({ ok: false, message: mapped.body.error.message }, mapped.status);
  }
}
