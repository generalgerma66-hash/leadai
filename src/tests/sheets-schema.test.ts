import { describe, expect, it } from "vitest";

import {
  WORKSHEETS,
  WORKSHEET_NAMES,
  checkWorksheetHeaders,
  getWorksheetHeaders,
} from "@/lib/sheets/schema";

describe("worksheet schema", () => {
  it("defines all 26 worksheets", () => {
    expect(WORKSHEET_NAMES).toHaveLength(26);
  });

  it("has columns and no duplicate headers in every worksheet", () => {
    for (const name of WORKSHEET_NAMES) {
      const headers = getWorksheetHeaders(name);
      expect(headers.length).toBeGreaterThan(0);
      expect(new Set(headers).size).toBe(headers.length);
    }
  });

  it("accepts matching headers", () => {
    const result = checkWorksheetHeaders("Users", WORKSHEETS.Users);
    expect(result.ok).toBe(true);
    expect(result.missing).toEqual([]);
    expect(result.unexpected).toEqual([]);
  });

  it("detects missing, unexpected and reordered headers", () => {
    const result = checkWorksheetHeaders("Users", ["name", "id", "extra"]);
    expect(result.ok).toBe(false);
    expect(result.missing.length).toBeGreaterThan(0);
    expect(result.unexpected).toContain("extra");
  });
});
