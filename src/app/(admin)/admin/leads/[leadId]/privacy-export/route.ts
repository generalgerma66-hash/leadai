import { requireAdminUser } from "@/features/auth/session.server";
import { getLeadPrivacyExport } from "@/features/privacy/privacy.service";
import { isAppError } from "@/lib/errors";

interface RouteContext {
  params: Promise<{ leadId: string }>;
}

/**
 * GET /admin/leads/[leadId]/privacy-export
 *
 * Authorised data-principal access export. Requires `privacy:manage` (and
 * lead scope) in the service layer; never cached.
 */
export async function GET(_request: Request, context: RouteContext) {
  const user = await requireAdminUser();
  const { leadId: id } = await context.params;
  const leadId = (() => {
    try {
      return decodeURIComponent(id);
    } catch {
      return id;
    }
  })();

  try {
    const details = await getLeadPrivacyExport(user, leadId);
    return Response.json(
      { exportedAt: new Date().toISOString(), ...details },
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="lead-${leadId}-privacy-export.json"`,
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    if (isAppError(error)) {
      return new Response(error.expose ? error.message : "Export failed", {
        status: error.status,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return new Response("Export failed", { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
