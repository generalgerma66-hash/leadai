/**
 * Retry with truncated exponential backoff and jitter.
 *
 * Used for Google Sheets calls (429/5xx) and other flaky upstreams. The sleep
 * and randomness functions are injectable so tests are deterministic.
 */

export class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "HttpStatusError";
  }
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  jitterRatio?: number;
  shouldRetry?: (error: unknown) => boolean;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  onRetry?: (info: { attempt: number; error: unknown; delayMs: number }) => void;
}

const DEFAULTS = {
  maxAttempts: 5,
  baseDelayMs: 250,
  maxDelayMs: 5_000,
  jitterRatio: 0.25,
};

export function isRetryableError(error: unknown): boolean {
  if (error instanceof HttpStatusError) {
    return error.status === 0 || error.status === 429 || error.status >= 500;
  }
  return false;
}

export function computeBackoffMs(
  attempt: number,
  options: Pick<RetryOptions, "baseDelayMs" | "maxDelayMs" | "jitterRatio"> = {},
  random: () => number = Math.random,
): number {
  const baseDelayMs = options.baseDelayMs ?? DEFAULTS.baseDelayMs;
  const maxDelayMs = options.maxDelayMs ?? DEFAULTS.maxDelayMs;
  const jitterRatio = options.jitterRatio ?? DEFAULTS.jitterRatio;

  const safeAttempt = Math.max(1, attempt);
  const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** (safeAttempt - 1));
  const jitter = exponential * jitterRatio * (random() * 2 - 1);
  return Math.max(0, Math.round(exponential + jitter));
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? DEFAULTS.maxAttempts;
  const shouldRetry = options.shouldRetry ?? isRetryableError;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;

  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      const isLastAttempt = attempt >= maxAttempts;
      if (isLastAttempt || !shouldRetry(error)) {
        throw error;
      }

      const computed = computeBackoffMs(attempt, options, random);
      const retryAfter =
        error instanceof HttpStatusError ? (error.retryAfterMs ?? 0) : 0;
      const delayMs = Math.max(computed, retryAfter);

      options.onRetry?.({ attempt, error, delayMs });
      await sleep(delayMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Retry failed");
}
