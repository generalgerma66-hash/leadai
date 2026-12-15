import { getServerEnv } from "@/config/env";
import { logger } from "@/lib/logging";
import { getSheetsClient } from "@/lib/sheets/client";

/**
 * Liveness/readiness probe.
 *
 * Reports only coarse status and never exposes secrets, spreadsheet ids or PII.
 * By default it does not call Google (to protect quota); pass `?deep=1` to add a
 * Sheets reachability check.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const deep = url.searchParams.get("deep") === "1";

  const checks: Record<string, "ok" | "error"> = {};
  let httpStatus = 200;

  try {
    getServerEnv();
    checks.env = "ok";
  } catch {
    checks.env = "error";
    httpStatus = 503;
  }

  if (deep && httpStatus === 200) {
    try {
      await getSheetsClient().getSheetTitles();
      checks.sheets = "ok";
    } catch (error) {
      checks.sheets = "error";
      httpStatus = 503;
      logger.warn("Health check: Sheets unreachable", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return Response.json(
    {
      status: httpStatus === 200 ? "ok" : "degraded",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks,
    },
    {
      status: httpStatus,
      headers: { "cache-control": "no-store" },
    },
  );
}
