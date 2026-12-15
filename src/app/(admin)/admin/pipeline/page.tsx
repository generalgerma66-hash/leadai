import type { Metadata } from "next";

import { PageHeader } from "@/components/admin/page-header";
import {
  PipelineBoard,
  type PipelineColumn,
} from "@/components/admin/pipeline-board";
import { requirePagePermission } from "@/features/auth/session.server";
import { getPipelineLeads } from "@/features/leads/lead-admin.service";
import { LEAD_STATUSES } from "@/features/leads/lead.types";
import { listAssignableUsers } from "@/features/users/user.service";
import { can } from "@/lib/auth/guards";
import { humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Pipeline",
};

export default async function PipelinePage() {
  const user = await requirePagePermission("pipeline:read");
  const [leads, assignableUsers] = await Promise.all([
    getPipelineLeads(user),
    listAssignableUsers(user),
  ]);

  const assigneeNames = Object.fromEntries(
    assignableUsers.map((person) => [person.id, person.name]),
  );

  const columns: PipelineColumn[] = LEAD_STATUSES.map((status) => ({
    status,
    label: humanize(status),
    cards: leads
      .filter((lead) => lead.status === status)
      .map((lead) => ({
        leadId: lead.lead_id,
        customerName: lead.customer_name,
        mobile: lead.mobile_number,
        city: lead.city,
        state: lead.state,
        productInterest: lead.product_interest,
        priority: lead.priority,
        nextFollowUpAt: lead.next_follow_up_at,
        assignedTo: lead.assigned_to,
      })),
  }));

  const total = leads.length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pipeline"
        description={`${total} visible ${total === 1 ? "lead" : "leads"} across ${LEAD_STATUSES.length} stages.`}
      />
      <PipelineBoard
        columns={columns}
        assigneeNames={assigneeNames}
        canMove={can(user, "leads:write")}
      />
    </div>
  );
}
