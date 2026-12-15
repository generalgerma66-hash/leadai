import { describe, expect, it } from "vitest";

import { UnauthorizedError } from "@/lib/errors";
import { readCookie, resolvePrincipal, type SessionUserRecord } from "@/lib/auth/principal";
import { SESSION_COOKIE_NAME, createSessionToken, revokeSession } from "@/lib/auth/session";

const SECRET = "test-secret-value-that-is-at-least-32-chars";

function requestWithToken(token: string): Request {
  return new Request("http://localhost/api/upload", {
    headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}` },
  });
}

function user(overrides: Partial<SessionUserRecord> = {}): SessionUserRecord {
  return {
    id: "USR_1",
    role: "content_editor",
    status: "active",
    sessionVersion: 3,
    email: "editor@hearlead.test",
    ...overrides,
  };
}

describe("readCookie", () => {
  it("extracts and decodes a cookie value", () => {
    const request = new Request("http://localhost/", {
      headers: { cookie: `a=1; ${SESSION_COOKIE_NAME}=abc%2Edef; z=2` },
    });
    expect(readCookie(request, SESSION_COOKIE_NAME)).toBe("abc.def");
  });

  it("returns undefined when the cookie is absent", () => {
    expect(readCookie(new Request("http://localhost/"), SESSION_COOKIE_NAME)).toBeUndefined();
  });
});

describe("resolvePrincipal", () => {
  it("rejects requests without a session cookie", async () => {
    await expect(resolvePrincipal(new Request("http://localhost/"), { secret: SECRET })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it("returns the principal for a valid token and active user", async () => {
    const { token } = createSessionToken({ sub: "USR_1", sv: 3 }, SECRET);
    const result = await resolvePrincipal(requestWithToken(token), {
      secret: SECRET,
      lookup: async () => user(),
    });
    expect(result).toEqual({ id: "USR_1", role: "content_editor", email: "editor@hearlead.test" });
  });

  it("rejects a token whose session version was revoked", async () => {
    const { token } = createSessionToken({ sub: "USR_1", sv: 3 }, SECRET);
    await expect(
      resolvePrincipal(requestWithToken(token), {
        secret: SECRET,
        lookup: async () => user({ sessionVersion: 4 }),
      }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("rejects an inactive or missing user", async () => {
    const { token } = createSessionToken({ sub: "USR_1", sv: 3 }, SECRET);
    await expect(
      resolvePrincipal(requestWithToken(token), {
        secret: SECRET,
        lookup: async () => user({ status: "suspended" }),
      }),
    ).rejects.toBeInstanceOf(UnauthorizedError);

    await expect(
      resolvePrincipal(requestWithToken(token), {
        secret: SECRET,
        lookup: async () => undefined,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("rejects an expired token", async () => {
    const { token } = createSessionToken(
      { sub: "USR_1", sv: 3, now: Date.now() - 10_000, ttlSeconds: 5 },
      SECRET,
    );
    await expect(
      resolvePrincipal(requestWithToken(token), { secret: SECRET, lookup: async () => user() }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("rejects a revoked (logged-out) token", async () => {
    const jti = `jti-${Math.random().toString(36).slice(2)}`;
    const { token, claims } = createSessionToken({ sub: "USR_1", sv: 3, jti }, SECRET);
    revokeSession(jti, claims.exp);
    await expect(
      resolvePrincipal(requestWithToken(token), { secret: SECRET, lookup: async () => user() }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
