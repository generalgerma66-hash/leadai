import "server-only";

import { randomBytes } from "node:crypto";

/**
 * Prefixed ULIDs.
 *
 * ULIDs are 26 characters (10 time + 16 random) in Crockford base32, lexically
 * sortable by time, and safe to store as text. Records use a typed prefix, e.g.
 * `LEAD_01J...`, so identifiers are self-describing and never row numbers.
 */

const ENCODING = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function encodeTime(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new Error("Invalid ULID timestamp");
  }

  let time = BigInt(Math.floor(timestamp));
  const base = BigInt(32);
  let output = "";
  for (let index = 0; index < 10; index += 1) {
    output = ENCODING[Number(time % base)] + output;
    time /= base;
  }
  return output;
}

function encodeRandom(): string {
  const bytes = randomBytes(16);
  let output = "";
  for (const byte of bytes) {
    output += ENCODING[byte & 31];
  }
  return output;
}

export function createUlid(timestamp: number = Date.now()): string {
  return `${encodeTime(timestamp)}${encodeRandom()}`;
}

export function createId(prefix: string, timestamp?: number): string {
  if (!/^[A-Z][A-Z0-9]*$/.test(prefix)) {
    throw new Error(`Invalid ID prefix: ${prefix}`);
  }
  return `${prefix}_${createUlid(timestamp)}`;
}

export function isUlid(value: string): boolean {
  return value.length === 26 && [...value].every((char) => ENCODING.includes(char));
}

export function hasPrefix(value: string, prefix: string): boolean {
  return value.startsWith(`${prefix}_`) && isUlid(value.slice(prefix.length + 1));
}
