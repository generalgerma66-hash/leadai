import { describe, expect, it } from "vitest";

import {
  HttpStatusError,
  computeBackoffMs,
  withRetry,
} from "@/lib/sheets/retry";

describe("computeBackoffMs", () => {
  it("grows exponentially and caps at max", () => {
    const options = { baseDelayMs: 100, maxDelayMs: 1_000, jitterRatio: 0 };
    expect(computeBackoffMs(1, options, () => 0.5)).toBe(100);
    expect(computeBackoffMs(2, options, () => 0.5)).toBe(200);
    expect(computeBackoffMs(3, options, () => 0.5)).toBe(400);
    expect(computeBackoffMs(10, options, () => 0.5)).toBe(1_000);
  });

  it("applies jitter within bounds", () => {
    const options = { baseDelayMs: 100, maxDelayMs: 1_000, jitterRatio: 0.5 };
    expect(computeBackoffMs(1, options, () => 0)).toBe(50);
    expect(computeBackoffMs(1, options, () => 1)).toBe(150);
  });
});

describe("withRetry", () => {
  it("retries retryable errors and then succeeds", async () => {
    let calls = 0;
    const delays: number[] = [];

    const result = await withRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw new HttpStatusError(503, "temporary");
        return "ok";
      },
      {
        baseDelayMs: 100,
        maxDelayMs: 1_000,
        jitterRatio: 0,
        random: () => 0.5,
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
    );

    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(delays).toEqual([100, 200]);
  });

  it("does not retry non-retryable errors", async () => {
    let calls = 0;
    await expect(
      withRetry(
        async () => {
          calls += 1;
          throw new HttpStatusError(400, "bad request");
        },
        { sleep: async () => {} },
      ),
    ).rejects.toBeInstanceOf(HttpStatusError);
    expect(calls).toBe(1);
  });

  it("honours Retry-After", async () => {
    let calls = 0;
    const delays: number[] = [];
    await withRetry(
      async () => {
        calls += 1;
        if (calls === 1) throw new HttpStatusError(429, "slow down", 5_000);
        return "ok";
      },
      {
        baseDelayMs: 100,
        jitterRatio: 0,
        random: () => 0.5,
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
    );
    expect(delays).toEqual([5_000]);
  });

  it("throws after exhausting attempts", async () => {
    let calls = 0;
    await expect(
      withRetry(
        async () => {
          calls += 1;
          throw new HttpStatusError(500, "boom");
        },
        { maxAttempts: 3, baseDelayMs: 1, jitterRatio: 0, sleep: async () => {} },
      ),
    ).rejects.toBeInstanceOf(HttpStatusError);
    expect(calls).toBe(3);
  });
});
