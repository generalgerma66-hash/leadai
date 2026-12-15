import { beforeEach, describe, expect, it, vi } from "vitest";

import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/lib/errors";

vi.mock("@/lib/auth/principal", () => ({ resolvePrincipal: vi.fn() }));
vi.mock("@/features/leads/lead-admin.service", () => ({
  listLeads: vi.fn(),
  getLeadDetails: vi.fn(),
  updateLead: vi.fn(),
  addLeadActivity: vi.fn(),
}));

import { GET as LIST_LEADS } from "@/app/api/leads/route";
import { GET as GET_LEAD, PATCH as PATCH_LEAD } from "@/app/api/leads/[id]/route";
import { POST as CREATE_ACTIVITY } from "@/app/api/leads/[id]/activities/route";
import { resolvePrincipal } from "@/lib/auth/principal";
import {
  addLeadActivity,
  getLeadDetails,
  listLeads,
  updateLead,
} from "@/features/leads/lead-admin.service";

const principal = { id: "USR_MANAGER", role: "sales_manager" as const };
const lead = { lead_id: "LEAD_1", customer_name: "Asha Rao", status: "callback_pending" };

function context(id: string) {
  return { params: Promise.resolve({ id }) };
}

function jsonRequest(url: string, method: string, body?: unknown): Request {
  return new Request(url, {
    method,
    headers: {
      "content-type": "application/json",
      origin: "https://hearlead.example",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.mocked(resolvePrincipal).mockReset();
  vi.mocked(resolvePrincipal).mockResolvedValue(principal);
  vi.mocked(listLeads).mockReset();
  vi.mocked(getLeadDetails).mockReset();
  vi.mocked(updateLead).mockReset();
  vi.mocked(addLeadActivity).mockReset();
});

describe("GET /api/leads", () => {
  it("requires an authenticated principal", async () => {
    vi.mocked(resolvePrincipal).mockRejectedValue(new UnauthorizedError());
    const response = await LIST_LEADS(
      new Request("https://hearlead.example/api/leads", { headers: { cookie: "bad" } }),
    );

    expect(response.status).toBe(401);
    expect(listLeads).not.toHaveBeenCalled();
  });

  it("returns paginated leads and parsed query filters", async () => {
    vi.mocked(listLeads).mockResolvedValue({
      items: [lead],
      page: 2,
      pageSize: 1,
      total: 3,
      totalPages: 3,
    } as never);

    const response = await LIST_LEADS(
      new Request("https://hearlead.example/api/leads?page=2&pageSize=1&status=contacted"),
    );
    const data = (await response.json()) as {
      ok: boolean;
      leads: Array<{ lead_id: string }>;
      pagination: { page: number; total: number };
    };

    expect(response.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.leads[0]?.lead_id).toBe("LEAD_1");
    expect(data.pagination).toMatchObject({ page: 2, total: 3 });
    expect(listLeads).toHaveBeenCalledWith(
      principal,
      expect.objectContaining({ page: 2, pageSize: 1, status: "contacted" }),
    );
  });

  it("rejects invalid query values with 400", async () => {
    const response = await LIST_LEADS(
      new Request("https://hearlead.example/api/leads?status=banana"),
    );

    expect(response.status).toBe(400);
    expect(listLeads).not.toHaveBeenCalled();
  });

  it("maps permission failures to 403", async () => {
    vi.mocked(listLeads).mockRejectedValue(new ForbiddenError("Missing permission: leads:read"));
    const response = await LIST_LEADS(new Request("https://hearlead.example/api/leads"));

    expect(response.status).toBe(403);
  });
});

describe("GET /api/leads/[id]", () => {
  it("returns lead details", async () => {
    vi.mocked(getLeadDetails).mockResolvedValue({
      lead,
      activities: [{ activity_id: "ACT_1" }],
      consentLogs: [{ consent_id: "CONS_1" }],
      followups: [{ followup_id: "FUP_1" }],
    } as never);

    const response = await GET_LEAD(
      new Request("https://hearlead.example/api/leads/LEAD_1"),
      context("LEAD_1"),
    );
    const data = (await response.json()) as { ok: boolean; lead: { lead_id: string } };

    expect(response.status).toBe(200);
    expect(data.lead.lead_id).toBe("LEAD_1");
    expect(getLeadDetails).toHaveBeenCalledWith(principal, "LEAD_1");
  });

  it("returns 404 for a missing or out-of-scope lead", async () => {
    vi.mocked(getLeadDetails).mockRejectedValue(new NotFoundError("Lead not found"));
    const response = await GET_LEAD(
      new Request("https://hearlead.example/api/leads/LEAD_missing"),
      context("LEAD_missing"),
    );

    expect(response.status).toBe(404);
  });
});

describe("PATCH /api/leads/[id]", () => {
  it("validates and normalises the patch before updating", async () => {
    vi.mocked(updateLead).mockResolvedValue(lead as never);

    const response = await PATCH_LEAD(
      jsonRequest("https://hearlead.example/api/leads/LEAD_1", "PATCH", {
        status: "contacted",
        mobileNumber: "+91 98765 43210",
      }),
      context("LEAD_1"),
    );

    expect(response.status).toBe(200);
    expect(updateLead).toHaveBeenCalledWith(
      principal,
      "LEAD_1",
      expect.objectContaining({ status: "contacted", mobileNumber: "9876543210" }),
    );
  });

  it("rejects invalid mobile numbers", async () => {
    const response = await PATCH_LEAD(
      jsonRequest("https://hearlead.example/api/leads/LEAD_1", "PATCH", {
        mobileNumber: "12345",
      }),
      context("LEAD_1"),
    );

    expect(response.status).toBe(400);
    expect(updateLead).not.toHaveBeenCalled();
  });

  it("rejects an empty patch", async () => {
    const response = await PATCH_LEAD(
      jsonRequest("https://hearlead.example/api/leads/LEAD_1", "PATCH", {}),
      context("LEAD_1"),
    );

    expect(response.status).toBe(400);
    expect(updateLead).not.toHaveBeenCalled();
  });
});

describe("POST /api/leads/[id]/activities", () => {
  it("creates an activity and returns 201", async () => {
    vi.mocked(addLeadActivity).mockResolvedValue({ activity_id: "ACT_1", lead_id: "LEAD_1" } as never);

    const response = await CREATE_ACTIVITY(
      jsonRequest("https://hearlead.example/api/leads/LEAD_1/activities", "POST", {
        activityType: "call",
        description: "Spoke to customer",
      }),
      context("LEAD_1"),
    );
    const data = (await response.json()) as { ok: boolean; activity: { activity_id: string } };

    expect(response.status).toBe(201);
    expect(data.activity.activity_id).toBe("ACT_1");
    expect(addLeadActivity).toHaveBeenCalledWith(
      principal,
      "LEAD_1",
      expect.objectContaining({ activityType: "call", description: "Spoke to customer" }),
    );
  });

  it("requires an activity description", async () => {
    const response = await CREATE_ACTIVITY(
      jsonRequest("https://hearlead.example/api/leads/LEAD_1/activities", "POST", {
        activityType: "call",
      }),
      context("LEAD_1"),
    );

    expect(response.status).toBe(400);
    expect(addLeadActivity).not.toHaveBeenCalled();
  });
});
