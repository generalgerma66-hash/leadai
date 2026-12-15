import { describe, expect, it } from "vitest";

import { getClientIp, isAllowedOrigin, splitRecipients } from "@/features/leads/http";

describe("splitRecipients", () => {
  it("splits on commas and semicolons and trims", () => {
    expect(splitRecipients("a@example.com, b@example.com;c@example.com")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
  });

  it("drops empty entries", () => {
    expect(splitRecipients(" , a@example.com ,, ")).toEqual(["a@example.com"]);
  });

  it("returns an empty array for blank input", () => {
    expect(splitRecipients("")).toEqual([]);
    expect(splitRecipients(undefined)).toEqual([]);
  });
});

describe("getClientIp", () => {
  it("uses the first x-forwarded-for address", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" });
    expect(getClientIp(headers)).toBe("203.0.113.5");
  });

  it("falls back to x-real-ip", () => {
    const headers = new Headers({ "x-real-ip": "198.51.100.9" });
    expect(getClientIp(headers)).toBe("198.51.100.9");
  });

  it("returns undefined when no address header exists", () => {
    expect(getClientIp(new Headers())).toBeUndefined();
  });
});

describe("isAllowedOrigin", () => {
  const requestUrl = "https://hearlead.example/api/leads";

  it("allows requests without an Origin header (server-to-server)", () => {
    expect(isAllowedOrigin(null, requestUrl)).toBe(true);
  });

  it("allows an origin matching the request host", () => {
    expect(isAllowedOrigin("https://hearlead.example", requestUrl)).toBe(true);
  });

  it("rejects a foreign origin", () => {
    expect(isAllowedOrigin("https://evil.example", requestUrl)).toBe(false);
  });

  it("rejects a malformed origin", () => {
    expect(isAllowedOrigin("not a url", requestUrl)).toBe(false);
  });
});
