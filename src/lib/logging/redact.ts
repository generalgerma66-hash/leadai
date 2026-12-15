/**
 * PII and secret redaction for logs.
 *
 * Logs must never contain passwords, tokens, keys, session cookies, mobile
 * numbers or email addresses. Redaction is applied to the whole context object
 * before it is serialised.
 */

const SENSITIVE_KEYS = new Set(
  [
    "password",
    "password_hash",
    "passwordhash",
    "current_password",
    "new_password",
    "secret",
    "session_secret",
    "token",
    "access_token",
    "refresh_token",
    "id_token",
    "authorization",
    "cookie",
    "set-cookie",
    "api_key",
    "apikey",
    "private_key",
    "secret_access_key",
    "turnstile_secret",
    "otp",
    "mobile",
    "phone",
    "phone_number",
    "email",
    "recipient",
    "ip",
    "ip_hash",
  ].map((key) => key.toLowerCase()),
);

const REDACTED = "[redacted]";

const EMAIL_IN_TEXT = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const INDIAN_MOBILE_IN_TEXT = /(?:\+?91[\s-]?)?\b[6-9]\d[\s-]?\d{4}[\s-]?\d{4}\b/g;
const BEARER_TOKEN_IN_TEXT = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;

function redactString(value: string): string {
  const redacted = value
    .replace(BEARER_TOKEN_IN_TEXT, "Bearer [redacted]")
    .replace(EMAIL_IN_TEXT, REDACTED)
    .replace(INDIAN_MOBILE_IN_TEXT, REDACTED);
  return redacted.length > 2000 ? `${redacted.slice(0, 2000)}…` : redacted;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normaliseKey(key: string): string {
  return key.replace(/[-\s]/g, "_").toLowerCase();
}

function isSensitiveKey(key: string): boolean {
  const normalised = normaliseKey(key);
  if (SENSITIVE_KEYS.has(normalised)) return true;
  return (
    normalised.endsWith("_token") ||
    normalised.endsWith("_secret") ||
    normalised.endsWith("_password") ||
    normalised.endsWith("_key")
  );
}

export function redact(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (depth > 6) return "[truncated]";

  if (value === null || value === undefined) return value;

  if (typeof value === "string") {
    return redactString(value);
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  if (typeof value === "function") {
    return "[function]";
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redact(value.message),
      code: isPlainObject(value) && typeof value.code === "string" ? value.code : undefined,
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1, seen));
  }

  if (isPlainObject(value)) {
    if (seen.has(value)) return "[circular]";
    seen.add(value);

    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      output[key] = isSensitiveKey(key) ? REDACTED : redact(entry, depth + 1, seen);
    }
    return output;
  }

  return String(value);
}
