import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ServerEnv } from "@/config/env";
import { UpstreamError } from "@/lib/errors";
import { getRateLimiter } from "@/lib/rate-limit";

vi.mock("@/config/env", () => {
  const env = {
    LEAD_RATE_LIMIT_PER_HOUR: 5,
    FEATURE_TURNSTILE: false,
  } satisfies Partial<ServerEnv>;
  return {
    getServerEnv: () => env,
    tryGetServerEnv: () => env,
    tryGetPublicEnv: () => null,
  };
});

vi.mock("@/features/leads/lead.service", () => ({
  submitLead: vi.fn(),
}));

vi.mock("@/features/leads/turnstile", () => ({
  verifyTurnstileToken: vi.fn(async () => true),
}));

import { POST } from "@/app/api/leads/route";
import { submitLead } from "@/features/leads/lead.service";

const SUBMISSION_ID = "11111111-1111-4111-8111-111111111111";

function body(overrides: Record<string, unknown> = {}) {
  return {
    name: "Asha Rao",
    mobile: "9876543210",
    consent: true,
    submissionId: SUBMISSION_ID,
    elapsedMs: 5_000,
    ...overrides,
  };
}

function request(
  payload: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request("https://hearlead.example/api/leads", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.20",
      ...headers,
    },
    body: JSON.stringify(payload),
  });
}

beforeEach(() => {
  getRateLimiter().reset();
  vi.clearAllMocks();
  vi.mocked(submitLead).mockResolvedValue({ outcome: "created", leadId: "LEAD_test" });
});

describe("POST /api/leads", () => {
  it("rejects a foreign origin before processing", async () => {
    const response = await POST(request(body(), { origin: "https://evil.example" }));
    expect(response.status).toBe(403);
    expect(submitLead).not.toHaveBeenCalled();
  });

  it("returns 400 with field errors for an invalid mobile", async () => {
    const response = await POST(request(body({ mobile: "12345" })));
    expect(response.status).toBe(400);
    const data = (await response.json()) as {
      ok: boolean;
      errors?: Record<string, string[]>;
    };
    expect(data.ok).toBe(false);
    expect(data.errors?.mobile?.[0]).toMatch(/valid/i);
    expect(submitLead).not.toHaveBeenCalled();
  });

  it("returns a generic success for honeypot submissions", async () => {
    const response = await POST(request(body({ honeypot: "spam bot" })));
    expect(response.status).toBe(200);
    const data = (await response.json()) as { ok: boolean };
    expect(data.ok).toBe(true);
    expect(submitLead).not.toHaveBeenCalled();
  });

  it("returns a generic success for submissions that are too fast", async () => {
    const response = await POST(request(body({ elapsedMs: 5 })));
    expect(response.status).toBe(200);
    expect(submitLead).not.toHaveBeenCalled();
  });

  it("submits a valid request with the normalised mobile", async () => {
    const response = await POST(request(body({ mobile: "+91 98765 43210" })));
    expect(response.status).toBe(200);

    const data = (await response.json()) as { ok: boolean; message: string };
    expect(data.ok).toBe(true);
    expect(data.message).toMatch(/thank you/i);

    expect(submitLead).toHaveBeenCalledTimes(1);
    const [input, context] = vi.mocked(submitLead).mock.calls[0]!;
    expect(input.mobile).toBe("9876543210");
    expect(context.ip).toBe("203.0.113.20");
  });

  it("returns a safe 503 when the upstream storage fails", async () => {
    vi.mocked(submitLead).mockRejectedValue(new UpstreamError("sheets down"));
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    try {
      const response = await POST(request(body()));
      expect(response.status).toBe(503);
      const data = (await response.json()) as { message: string };
      expect(data.message).toMatch(/could not submit/i);
      expect(data.message).not.toMatch(/sheet/i);
    } finally {
      logSpy.mockRestore();
    }
  });

  it("rate limits repeated submissions from the same IP", async () => {
    const statuses: number[] = [];
    for (let index = 0; index < 6; index += 1) {
      const response = await POST(
        request(
          body({
            mobile: `98765432${String(10 + index).padStart(2, "0")}`,
            submissionId: `11111111-1111-4111-8111-1111111111${String(10 + index)}`,
          }),
        ),
      );
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 5).every((status) => status === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});
