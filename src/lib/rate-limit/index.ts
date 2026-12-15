import "server-only";

import { RateLimitError } from "@/lib/errors";

/**
 * Fixed-window rate limiter.
 *
 * The default implementation is process-local (single instance). Before
 * horizontal scaling, swap this for a Redis- or WAF-backed limiter behind the
 * same interface.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(key: string, limit: number, windowMs: number, cost?: number): RateLimitResult;
  reset(key?: string): void;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_TRACKED_KEYS = 10_000;

export class InMemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly now: () => number = Date.now) {}

  check(key: string, limit: number, windowMs: number, cost = 1): RateLimitResult {
    if (limit <= 0) {
      throw new Error("Rate limit must be positive");
    }
    if (cost <= 0) {
      return {
        allowed: true,
        limit,
        remaining: limit,
        resetAt: this.now(),
        retryAfterSeconds: 0,
      };
    }

    const currentTime = this.now();
    this.evictIfNeeded(currentTime);

    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= currentTime) {
      bucket = { count: 0, resetAt: currentTime + windowMs };
      this.buckets.set(key, bucket);
    }

    bucket.count += cost;
    const allowed = bucket.count <= limit;
    const remaining = Math.max(0, limit - bucket.count);
    const retryAfterSeconds = allowed
      ? 0
      : Math.max(1, Math.ceil((bucket.resetAt - currentTime) / 1000));

    return {
      allowed,
      limit,
      remaining,
      resetAt: bucket.resetAt,
      retryAfterSeconds,
    };
  }

  reset(key?: string): void {
    if (key === undefined) {
      this.buckets.clear();
      return;
    }
    this.buckets.delete(key);
  }

  private evictIfNeeded(currentTime: number): void {
    if (this.buckets.size < MAX_TRACKED_KEYS) return;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= currentTime) {
        this.buckets.delete(key);
      }
    }
  }
}

let singleton: RateLimiter | null = null;

export function getRateLimiter(): RateLimiter {
  if (!singleton) {
    singleton = new InMemoryRateLimiter();
  }
  return singleton;
}

export function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  cost = 1,
): RateLimitResult {
  const result = getRateLimiter().check(key, limit, windowMs, cost);
  if (!result.allowed) {
    throw new RateLimitError("Too many requests. Please try again shortly.", {
      retryAfterSeconds: result.retryAfterSeconds,
      resetAt: result.resetAt,
    });
  }
  return result;
}
