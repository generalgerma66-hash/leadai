import { requireAdminUser } from "@/features/auth/session.server";
import { leadListQuerySchema } from "@/features/leads/lead-admin.schema";
import { exportLeads } from "@/features/leads/lead-admin.service";
import type { LeadRow } from "@/features/leads/lead.types";
import { isAppError } from "@/lib/errors";
import { flattenSearchParams } from "@/features/admin/search-params";

const COLUMNS: Array<{ header: string; value: (lead: LeadRow) => string }> = [
  { header: "Lead ID", value: (lead) => lead.lead_id },
  { header: "Created at", value: (lead) => lead.created_at },
  { header: "Customer name", value: (lead) => lead.customer_name },
  { header: "Mobile", value: (lead) => lead.mobile_number },
  { header: "City", value: (lead) => lead.city ?? "" },
  { header: "State", value: (lead) => lead.state ?? "" },
  { header: "Enquiry type", value: (lead) => lead.enquiry_type },
  { header: "Product interest", value: (lead) => lead.product_interest ?? "" },
  { header: "Source", value: (lead) => lead.source },
  { header: "Status", value: (lead) => lead.status },
  { header: "Priority", value: (lead) => lead.priority },
  { header: "Assigned to", value: (lead) => lead.assigned_to ?? "" },
  { header: "Consent", value: (lead) => lead.consent },
  { header: "Next follow-up", value: (lead) => lead.next_follow_up_at ?? "" },
];

function escapeCsv(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request): Promise<Response> {
  const user = await requireAdminUser();
  const url = new URL(request.url);
  const params = flattenSearchParams(Object.fromEntries(url.searchParams.entries()));
  const parsed = leadListQuerySchema.safeParse(params);
  const query = parsed.success ? parsed.data : leadListQuerySchema.parse({});

  try {
    const leads = await exportLeads(user, query);
    const lines = [
      COLUMNS.map((column) => escapeCsv(column.header)).join(","),
      ...leads.map((lead) => COLUMNS.map((column) => escapeCsv(column.value(lead))).join(",")),
    ];
    const filename = `leads-${new Date().toISOString().slice(0, 10)}.csv`;

    return new Response(`\uFEFF${lines.join("\r\n")}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (isAppError(error)) {
      return new Response(error.expose ? error.message : "Export failed", {
        status: error.status,
      });
    }
    return new Response("Export failed", { status: 500 });
  }
}
