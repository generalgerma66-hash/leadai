import { describe, expect, it } from "vitest";

import { formatIndianMobile, isValidIndianMobile, normalizeIndianMobile } from "@/lib/utils/phone";

describe("normalizeIndianMobile", () => {
  it("accepts a plain 10-digit number", () => {
    expect(normalizeIndianMobile("9876543210")).toBe("9876543210");
  });

  it("accepts spaces, dashes and a +91 prefix", () => {
    expect(normalizeIndianMobile("+91 98765-43210")).toBe("9876543210");
  });

  it("accepts a leading zero", () => {
    expect(normalizeIndianMobile("09876543210")).toBe("9876543210");
  });

  it("accepts a 91 country code without a plus", () => {
    expect(normalizeIndianMobile("919876543210")).toBe("9876543210");
  });

  it("rejects numbers that do not start with 6-9", () => {
    expect(normalizeIndianMobile("5876543210")).toBeNull();
  });

  it("rejects short numbers", () => {
    expect(normalizeIndianMobile("987654321")).toBeNull();
  });
});

describe("formatIndianMobile", () => {
  it("formats a valid number", () => {
    expect(formatIndianMobile("9876543210")).toBe("+91 98765 43210");
  });

  it("returns the input when invalid", () => {
    expect(formatIndianMobile("12345")).toBe("12345");
  });
});

describe("isValidIndianMobile", () => {
  it("matches normalizeIndianMobile", () => {
    expect(isValidIndianMobile("+91 98765 43210")).toBe(true);
    expect(isValidIndianMobile("12345")).toBe(false);
  });
});
