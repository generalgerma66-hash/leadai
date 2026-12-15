import { describe, expect, it } from "vitest";

import {
  parseBoolean,
  parseJson,
  parseNumber,
  recordToRow,
  rowToRecord,
  toCell,
} from "@/lib/sheets/values";

describe("cell conversion", () => {
  it("normalises values for RAW writes", () => {
    expect(toCell(null)).toBe("");
    expect(toCell(undefined)).toBe("");
    expect(toCell(true)).toBe("TRUE");
    expect(toCell(false)).toBe("FALSE");
    expect(toCell(42)).toBe("42");
    expect(toCell("=SUM(A1)")).toBe("=SUM(A1)");
    expect(toCell({ a: 1 })).toBe('{"a":1}');
    expect(toCell(Number.NaN)).toBe("");
  });

  it("maps rows to records using header order", () => {
    const record = rowToRecord(["id", "name", "version"], ["USR_1", "Asha", 3]);
    expect(record).toEqual({ id: "USR_1", name: "Asha", version: "3" });
  });

  it("maps records back to rows and fills missing fields", () => {
    const headers = ["id", "name", "active"];
    expect(recordToRow(headers, { id: "USR_1", active: true })).toEqual([
      "USR_1",
      "",
      "TRUE",
    ]);
  });
});

describe("parsing helpers", () => {
  it("parses booleans", () => {
    expect(parseBoolean("TRUE")).toBe(true);
    expect(parseBoolean("1")).toBe(true);
    expect(parseBoolean("no")).toBe(false);
    expect(parseBoolean("")).toBe(false);
    expect(parseBoolean(undefined)).toBe(false);
  });

  it("parses numbers safely", () => {
    expect(parseNumber("12")).toBe(12);
    expect(parseNumber("")).toBeUndefined();
    expect(parseNumber("abc")).toBeUndefined();
    expect(parseNumber(undefined)).toBeUndefined();
  });

  it("parses JSON with a fallback", () => {
    expect(parseJson('{"a":1}', {})).toEqual({ a: 1 });
    expect(parseJson("not json", { fallback: true })).toEqual({ fallback: true });
    expect(parseJson("", [])).toEqual([]);
  });
});
