import { describe, expect, it } from "vitest";

import { redact } from "@/lib/logging/redact";

type Redacted = Record<string, unknown>;

describe("redact", () => {
  it("removes sensitive and PII fields", () => {
    const output = redact({
      password: "hunter2",
      mobile: "9876543210",
      email: "user@example.com",
      token: "abc",
      nested: { secret_access_key: "key", name: "Asha" },
    }) as Redacted;

    expect(output.password).toBe("[redacted]");
    expect(output.mobile).toBe("[redacted]");
    expect(output.email).toBe("[redacted]");
    expect(output.token).toBe("[redacted]");
    const nested = output.nested as Redacted;
    expect(nested.secret_access_key).toBe("[redacted]");
    expect(nested.name).toBe("Asha");
  });

  it("redacts inside arrays", () => {
    const output = redact([{ api_key: "k" }, { ok: true }]) as Redacted[];
    expect((output[0] as Redacted).api_key).toBe("[redacted]");
    expect((output[1] as Redacted).ok).toBe(true);
  });

  it("redacts error objects without leaking stacks", () => {
    const output = redact(new Error("boom")) as Redacted;
    expect(output.message).toBe("boom");
    expect(output.stack).toBeUndefined();
  });

  it("does not recurse forever on circular objects", () => {
    const circular: Record<string, unknown> = { name: "x" };
    circular.self = circular;
    const output = redact(circular) as Redacted;
    expect(output.self).toBe("[circular]");
  });

  it("truncates very long strings", () => {
    const output = redact("a".repeat(3_000)) as string;
    expect(output.length).toBeLessThan(3_000);
    expect(output.endsWith("…")).toBe(true);
  });
});
