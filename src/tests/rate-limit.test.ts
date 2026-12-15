import { describe, expect, it } from "vitest";

import { RateLimitError } from "@/lib/errors";
import { InMemoryRateLimiter, enforceRateLimit } from "@/lib/rate-limit";

describe("InMemoryRateLimiter", () => {
  it("allows up to the limit and then denies", () => {
    let now = 1_000;
    const limiter = new InMemoryRateLimiter(() => now);

    expect(limiter.check("ip:1", 2, 1_000).allowed).toBe(true);
    expect(limiter.check("ip:1", 2, 1_000).allowed).toBe(true);

    const denied = limiter.check("ip:1", 2, 1_000);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBeGreaterThan(0);

    now += 1_001;
    expect(limiter.check("ip:1", 2, 1_000).allowed).toBe(true);
  });

  it("tracks keys independently", () => {
    const limiter = new InMemoryRateLimiter(() => 5_000);
    expect(limiter.check("a", 1, 1_000).allowed).toBe(true);
    expect(limiter.check("b", 1, 1_000).allowed).toBe(true);
  });

  it("supports weighted cost", () => {
    const limiter = new InMemoryRateLimiter(() => 0);
    expect(limiter.check("k", 5, 1_000, 4).allowed).toBe(true);
    expect(limiter.check("k", 5, 1_000, 2).allowed).toBe(false);
  });

  it("resets a key or the whole limiter", () => {
    const limiter = new InMemoryRateLimiter(() => 0);
    limiter.check("k", 1, 1_000);
    expect(limiter.check("k", 1, 1_000).allowed).toBe(false);
    limiter.reset("k");
    expect(limiter.check("k", 1, 1_000).allowed).toBe(true);
    limiter.reset();
    expect(limiter.check("other", 1, 1_000).allowed).toBe(true);
  });

  it("throws a RateLimitError when enforced", () => {
    const key = `test:${Math.random()}`;
    enforceRateLimit(key, 1, 60_000);
    expect(() => enforceRateLimit(key, 1, 60_000)).toThrow(RateLimitError);
  });
});
