import "server-only";

import { ConfigurationError } from "@/lib/errors";

import worksheets from "./worksheets.json";

/**
 * Canonical worksheet contract.
 *
 * `worksheets.json` is the single source of truth for worksheet names and
 * header order. It is shared with the setup script (`scripts/verify-sheets.mjs`)
 * so the app and the script cannot drift.
 */

export const WORKSHEETS = worksheets as Record<string, readonly string[]>;

export type WorksheetName = keyof typeof worksheets;

export const WORKSHEET_NAMES = Object.keys(WORKSHEETS) as WorksheetName[];

export function getWorksheetHeaders(name: WorksheetName): readonly string[] {
  return WORKSHEETS[name];
}

export function isWorksheetName(value: string): value is WorksheetName {
  return Object.prototype.hasOwnProperty.call(WORKSHEETS, value);
}

export interface HeaderCheck {
  ok: boolean;
  missing: string[];
  unexpected: string[];
  orderMismatch: boolean;
  actual: string[];
  expected: readonly string[];
}

export function checkWorksheetHeaders(
  name: WorksheetName,
  actual: readonly string[],
): HeaderCheck {
  const expected = getWorksheetHeaders(name);
  const normalisedActual = actual.map((header) => header.trim());
  const expectedSet = new Set(expected);
  const actualSet = new Set(normalisedActual);

  const missing = expected.filter((header) => !actualSet.has(header));
  const unexpected = normalisedActual.filter((header) => !expectedSet.has(header));
  const orderMismatch =
    missing.length === 0 &&
    unexpected.length === 0 &&
    (normalisedActual.length !== expected.length ||
      normalisedActual.some((header, index) => header !== expected[index]));

  return {
    ok: missing.length === 0 && unexpected.length === 0 && !orderMismatch,
    missing,
    unexpected,
    orderMismatch,
    actual: normalisedActual,
    expected,
  };
}

export function assertWorksheetHeaders(name: WorksheetName, actual: readonly string[]): void {
  const check = checkWorksheetHeaders(name, actual);
  if (check.ok) return;

  throw new ConfigurationError(`Worksheet "${name}" headers do not match the schema`, {
    worksheet: name,
    missing: check.missing,
    unexpected: check.unexpected,
    orderMismatch: check.orderMismatch,
  });
}
