import { describe, expect, it } from "vitest";

import { createId, createUlid, hasPrefix, isUlid } from "@/lib/utils/id";

describe("ULID helpers", () => {
  it("creates a valid 26-character ULID", () => {
    const ulid = createUlid();
    expect(ulid).toHaveLength(26);
    expect(isUlid(ulid)).toBe(true);
  });

  it("prefixes identifiers", () => {
    const id = createId("LEAD");
    expect(id.startsWith("LEAD_")).toBe(true);
    expect(hasPrefix(id, "LEAD")).toBe(true);
    expect(hasPrefix(id, "USR")).toBe(false);
  });

  it("encodes time so later ids sort after earlier ones", () => {
    const earlier = createUlid(1_700_000_000_000);
    const later = createUlid(1_700_000_001_000);
    expect(later > earlier).toBe(true);
  });

  it("generates unique ids", () => {
    const ids = new Set(Array.from({ length: 50 }, () => createUlid()));
    expect(ids.size).toBe(50);
  });

  it("rejects an invalid prefix", () => {
    expect(() => createId("lowercase")).toThrow(/Invalid ID prefix/);
    expect(() => createId("BAD-PREFIX")).toThrow(/Invalid ID prefix/);
  });
});
