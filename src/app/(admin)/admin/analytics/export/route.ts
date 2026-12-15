import { requireAdminUser } from "@/features/auth/session.server";
import { recordAuditEvent } from "@/lib/audit";
import { flattenSearchParams } from "@/features/admin/search-params";
import { exportAnalyticsReport } from "@/features/analytics/analytics.export";
import { isAppError } from "@/lib/errors";

/**
 * GET /admin/analytics/export?format=csv|xlsx
 *
 * Requires `analytics:export` in the service layer. The response contains
 * aggregate dashboard data only; no customer names, mobile numbers, messages
 * or lead-level rows are exported.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await requireAdminUser();
  const url = new URL(request.url);
  const params = flattenSearchParams(Object.fromEntries(url.searchParams.entries()));
  const format = params.format === "xlsx" ? "xlsx" : "csv";
  delete params.format;

  try {
    const report = await exportAnalyticsReport(user, params, format);
    await recordAuditEvent({
      actor: user,
      action: "analytics.exported",
      entityType: "analytics_report",
      summary: `Analytics ${format.toUpperCase()} export downloaded`,
      changes: { format, filename: report.filename },
    });
    const body =
      typeof report.body === "string" ? report.body : new Uint8Array(report.body);
    return new Response(body, {
      headers: {
        "Content-Type": report.contentType,
        "Content-Disposition": `attachment; filename="${report.filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (isAppError(error)) {
      return new Response(error.expose ? error.message : "Export failed", {
        status: error.status,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return new Response("Export failed", {
      status: 500,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
