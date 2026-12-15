import { describe, expect, it } from "vitest";

import { leadFormSchema, leadSubmissionSchema } from "@/features/leads/lead.schema";

const SUBMISSION_ID = "0b8e7a1c-9f3d-4d8e-8a51-2f4c6b7d9e10";

const validInput = {
  name: "Asha Rao",
  mobile: "9876543210",
  consent: true,
  submissionId: SUBMISSION_ID,
};

describe("leadSubmissionSchema", () => {
  it("accepts the minimum required fields", () => {
    const parsed = leadSubmissionSchema.parse(validInput);
    expect(parsed.name).toBe("Asha Rao");
    expect(parsed.mobile).toBe("9876543210");
    expect(parsed.landingPage).toBe("/");
    expect(parsed.honeypot).toBe("");
  });

  it("normalises the mobile number", () => {
    const parsed = leadSubmissionSchema.parse({
      ...validInput,
      mobile: "+91 98765 43210",
    });
    expect(parsed.mobile).toBe("9876543210");
  });

  it("cleans control characters and collapses whitespace in the name", () => {
    const parsed = leadSubmissionSchema.parse({
      ...validInput,
      name: "  Asha\u0000   Rao  ",
    });
    expect(parsed.name).toBe("Asha Rao");
  });

  it("rejects an invalid mobile number", () => {
    const result = leadSubmissionSchema.safeParse({ ...validInput, mobile: "12345" });
    expect(result.success).toBe(false);
  });

  it("requires explicit consent", () => {
    const result = leadSubmissionSchema.safeParse({ ...validInput, consent: false });
    expect(result.success).toBe(false);
  });

  it("requires a valid submission id", () => {
    const result = leadSubmissionSchema.safeParse({
      ...validInput,
      submissionId: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an overly long message", () => {
    const result = leadSubmissionSchema.safeParse({
      ...validInput,
      message: "x".repeat(501),
    });
    expect(result.success).toBe(false);
  });
});

describe("leadFormSchema", () => {
  it("accepts an unchecked consent value at the type level", () => {
    const result = leadFormSchema.safeParse({
      name: "Asha Rao",
      mobile: "9876543210",
      consent: false,
    });
    expect(result.success).toBe(false);
  });

  it("accepts a valid form", () => {
    const result = leadFormSchema.safeParse({
      name: "Asha Rao",
      mobile: "9876543210",
      consent: true,
      city: "Pune",
    });
    expect(result.success).toBe(true);
  });
});
