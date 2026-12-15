import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { UnauthorizedError } from "@/lib/errors";

/**
 * Stateless, signed session tokens.
 *
 * Format: `base64url(payloadJson).base64url(hmacSha256)`. Claims:
 *   sub - user id
 *   sv  - session version (increment to revoke all sessions for a user)
 *   jti - unique token id (used for logout denylist)
 *   iat - issued-at (seconds)
 *   exp - expiry (seconds)
 *
 * The token is stored in an HttpOnly cookie. Server code must additionally
 * verify `sv` against the user record and check the jti denylist.
 */

export const SESSION_COOKIE_NAME = "hl_session";
export const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 8;

export interface SessionClaims {
  sub: string;
  sv: number;
  jti: string;
  iat: number;
  exp: number;
}

export interface CreateSessionOptions {
  sub: string;
  sv: number;
  ttlSeconds?: number;
  now?: number;
  jti?: string;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

function sign(payload: string, secret: string): string {
  return base64UrlEncode(createHmac("sha256", secret).update(payload).digest());
}

export function createSessionToken(
  options: CreateSessionOptions,
  secret: string,
): { token: string; claims: SessionClaims } {
  if (!secret || secret.length < 32) {
    throw new Error("Session secret must be at least 32 characters");
  }

  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);
  const ttl = options.ttlSeconds ?? DEFAULT_SESSION_TTL_SECONDS;

  const claims: SessionClaims = {
    sub: options.sub,
    sv: options.sv,
    jti: options.jti ?? randomBytes(16).toString("base64url"),
    iat: nowSeconds,
    exp: nowSeconds + ttl,
  };

  const payload = base64UrlEncode(JSON.stringify(claims));
  const signature = sign(payload, secret);
  return { token: `${payload}.${signature}`, claims };
}

function isSessionClaims(value: unknown): value is SessionClaims {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.sub === "string" &&
    candidate.sub.length > 0 &&
    typeof candidate.sv === "number" &&
    Number.isInteger(candidate.sv) &&
    typeof candidate.jti === "string" &&
    candidate.jti.length > 0 &&
    typeof candidate.iat === "number" &&
    typeof candidate.exp === "number"
  );
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): SessionClaims {
  if (!token || !secret) {
    throw new UnauthorizedError();
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new UnauthorizedError("Invalid session");
  }

  const [payload, signature] = parts;
  const expectedSignature = sign(payload, secret);

  const provided = Buffer.from(signature);
  const expected = Buffer.from(expectedSignature);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    throw new UnauthorizedError("Invalid session");
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(base64UrlDecode(payload).toString("utf8"));
  } catch {
    throw new UnauthorizedError("Invalid session");
  }

  if (!isSessionClaims(decoded)) {
    throw new UnauthorizedError("Invalid session");
  }

  if (decoded.exp * 1000 <= nowMs) {
    throw new UnauthorizedError("Session expired");
  }

  if (isSessionRevoked(decoded.jti, nowMs)) {
    throw new UnauthorizedError("Session revoked");
  }

  return decoded;
}

const revokedTokens = new Map<string, number>();

export function revokeSession(jti: string, expSeconds: number): void {
  revokedTokens.set(jti, expSeconds * 1000);
  pruneRevoked(Date.now());
}

export function isSessionRevoked(jti: string, nowMs: number = Date.now()): boolean {
  const expiresAt = revokedTokens.get(jti);
  if (expiresAt === undefined) return false;
  if (expiresAt <= nowMs) {
    revokedTokens.delete(jti);
    return false;
  }
  return true;
}

function pruneRevoked(nowMs: number): void {
  if (revokedTokens.size < 1000) return;
  for (const [jti, expiresAt] of revokedTokens) {
    if (expiresAt <= nowMs) revokedTokens.delete(jti);
  }
}

export interface SessionCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
}

export function sessionCookieOptions(
  secure: boolean,
  ttlSeconds: number = DEFAULT_SESSION_TTL_SECONDS,
): SessionCookieOptions {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: ttlSeconds,
  };
}
