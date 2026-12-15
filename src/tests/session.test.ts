import { describe, expect, it } from "vitest";

import { UnauthorizedError } from "@/lib/errors";
import {
  createSessionToken,
  isSessionRevoked,
  revokeSession,
  verifySessionToken,
} from "@/lib/auth/session";

const secret = "s".repeat(40);

describe("session tokens", () => {
  it("creates and verifies a token", () => {
    const { token, claims } = createSessionToken({ sub: "USR_1", sv: 3 }, secret);
    expect(claims.sub).toBe("USR_1");
    expect(claims.sv).toBe(3);
    expect(claims.exp).toBeGreaterThan(claims.iat);

    const verified = verifySessionToken(token, secret);
    expect(verified).toMatchObject({ sub: "USR_1", sv: 3, jti: claims.jti });
  });

  it("rejects a tampered payload", () => {
    const { token } = createSessionToken({ sub: "USR_1", sv: 1 }, secret);
    const [, signature] = token.split(".");
    const forgedPayload = Buffer.from(JSON.stringify({ sub: "USR_2", sv: 1 })).toString(
      "base64url",
    );
    expect(() => verifySessionToken(`${forgedPayload}.${signature}`, secret)).toThrow(
      UnauthorizedError,
    );
  });

  it("rejects a token signed with another secret", () => {
    const { token } = createSessionToken({ sub: "USR_1", sv: 1 }, secret);
    expect(() => verifySessionToken(token, "d".repeat(40))).toThrow(UnauthorizedError);
  });

  it("rejects expired tokens", () => {
    const { token } = createSessionToken(
      { sub: "USR_1", sv: 1, ttlSeconds: -10 },
      secret,
    );
    expect(() => verifySessionToken(token, secret)).toThrow(/expired/i);
  });

  it("rejects revoked tokens", () => {
    const { token, claims } = createSessionToken({ sub: "USR_1", sv: 1 }, secret);
    revokeSession(claims.jti, claims.exp);
    expect(isSessionRevoked(claims.jti)).toBe(true);
    expect(() => verifySessionToken(token, secret)).toThrow(/revoked/i);
  });

  it("rejects malformed tokens", () => {
    expect(() => verifySessionToken("not-a-token", secret)).toThrow(UnauthorizedError);
    expect(() => verifySessionToken("a.b.c", secret)).toThrow(UnauthorizedError);
  });
});
