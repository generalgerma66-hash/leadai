import { z } from "zod";

/**
 * Environment access.
 *
 * - `publicEnv` is safe to import anywhere (browser or server).
 * - `getServerEnv()` must only be called from server code. It throws if invoked
 *   in the browser and parses lazily so a missing variable fails on first use
 *   with a clear message.
 *
 * Never read `process.env` directly outside this module.
 */

const booleanish = z
  .enum(["true", "false", "1", "0"])
  .transform((value) => value === "true" || value === "1");

const optionalBooleanish = booleanish.default(false);

const publicSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().min(1),
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_ALLOW_INDEXING: booleanish,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional().default(""),
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().optional().default(""),
});

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.url(),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  SESSION_TTL_SECONDS: z.coerce.number().int().min(900).max(86_400).default(28_800),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  CRON_SECRET: z.string().min(16, "CRON_SECRET must be at least 16 characters"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  // Optional first super-admin bootstrap, consumed by scripts/create-admin.mjs.
  // The super admin then creates the rest of the staff accounts in /admin/users.
  BOOTSTRAP_ADMIN_EMAIL: z.string().optional().default(""),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().optional().default(""),
  BOOTSTRAP_ADMIN_NAME: z.string().optional().default("Super Admin"),

  GOOGLE_SERVICE_ACCOUNT_EMAIL: z.email(),
  GOOGLE_PRIVATE_KEY: z
    .string()
    .min(1)
    .transform((value) => value.replace(/\\n/g, "\n")),
  GOOGLE_PROJECT_ID: z.string().optional().default(""),
  SHEETS_SPREADSHEET_ID: z.string().min(1),

  GA4_PROPERTY_ID: z.string().optional().default(""),
  GOOGLE_GA4_ENABLED: optionalBooleanish,
  GA4_CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(3600),

  TIGRIS_ACCESS_KEY_ID: z.string().min(1),
  TIGRIS_SECRET_ACCESS_KEY: z.string().min(1),
  TIGRIS_BUCKET_NAME: z.string().min(1),
  TIGRIS_ENDPOINT: z.url().default("https://t3.storage.dev"),
  TIGRIS_REGION: z.string().default("auto"),
  // Optional public CDN origin for public assets; derived from the endpoint when empty.
  TIGRIS_PUBLIC_URL_BASE: z.string().optional().default(""),
  // Force path-style addressing (needed for endpoints without wildcard DNS).
  TIGRIS_FORCE_PATH_STYLE: optionalBooleanish,
  // Legacy split-bucket names retained for deployments that still use them.
  TIGRIS_BUCKET_PUBLIC: z.string().optional().default(""),
  TIGRIS_BUCKET_PRIVATE: z.string().optional().default(""),

  EMAIL_PROVIDER: z.enum(["resend", "smtp", ""]).optional().default(""),
  EMAIL_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().optional().default(""),
  NOTIFY_TO_SALES: z.string().optional().default(""),

  TURNSTILE_SECRET_KEY: z.string().optional().default(""),
  LEAD_DUPLICATE_WINDOW_HOURS: z.coerce.number().int().positive().default(24),
  LEAD_RATE_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(5),

  FEATURE_GA4: optionalBooleanish,
  FEATURE_TURNSTILE: optionalBooleanish,
}).superRefine(assertProductionEnv);

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

function assertProductionEnv(env: ServerEnv, context: z.RefinementCtx): void {
  if (env.BOOTSTRAP_ADMIN_EMAIL || env.BOOTSTRAP_ADMIN_PASSWORD) {
    if (!z.email().safeParse(env.BOOTSTRAP_ADMIN_EMAIL).success) {
      context.addIssue({
        code: "custom",
        path: ["BOOTSTRAP_ADMIN_EMAIL"],
        message: "BOOTSTRAP_ADMIN_EMAIL must be a valid email when bootstrap credentials are set",
      });
    }
    if (env.BOOTSTRAP_ADMIN_PASSWORD.length < 12) {
      context.addIssue({
        code: "custom",
        path: ["BOOTSTRAP_ADMIN_PASSWORD"],
        message: "BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters",
      });
    }
  }

  if (env.NODE_ENV !== "production") return;
  if (!env.APP_URL.startsWith("https://")) {
    context.addIssue({ code: "custom", path: ["APP_URL"], message: "APP_URL must use https in production" });
  }
  for (const [path, value] of [
    ["SESSION_SECRET", env.SESSION_SECRET],
    ["CRON_SECRET", env.CRON_SECRET],
  ] as const) {
    if (/replace-with|example|changeme|placeholder/i.test(value)) {
      context.addIssue({ code: "custom", path: [path], message: `${path} must not use a placeholder value in production` });
    }
  }
}

function readPublicSource() {
  return {
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_ALLOW_INDEXING: process.env.NEXT_PUBLIC_ALLOW_INDEXING,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  };
}

let cachedPublicEnv: PublicEnv | null = null;

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_APP_NAME: source.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_APP_URL: source.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_ALLOW_INDEXING: source.NEXT_PUBLIC_ALLOW_INDEXING,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: source.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: source.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  });
  if (!parsed.success) {
    throw new Error(`Invalid public environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function getPublicEnv(): PublicEnv {
  if (!cachedPublicEnv) {
    cachedPublicEnv = parsePublicEnv(readPublicSource());
  }
  return cachedPublicEnv;
}

let cachedServerEnv: ServerEnv | null = null;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const parsed = serverSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid server environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must only be called on the server");
  }
  if (!cachedServerEnv) {
    cachedServerEnv = parseServerEnv(process.env);
  }
  return cachedServerEnv;
}

export function isProduction(): boolean {
  return getServerEnv().NODE_ENV === "production";
}

const LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function normaliseOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Canonical public origin used by metadata, sitemap, robots and JSON-LD.
 *
 * Hosts without a custom domain (Render's `*.onrender.com`) are detected via
 * `RENDER_EXTERNAL_URL`, which Render injects automatically. An explicitly
 * configured public URL wins unless it still points at localhost, so a stale
 * local value can never leak into the deployed canonical tags.
 */
export function getPublicSiteUrl(): string {
  const configured = normaliseOrigin(process.env.NEXT_PUBLIC_APP_URL);
  const app = normaliseOrigin(process.env.APP_URL);
  const render = normaliseOrigin(process.env.RENDER_EXTERNAL_URL);
  const deployedApp = app && !LOCALHOST_ORIGIN.test(app) ? app : null;

  if (render && (!configured || LOCALHOST_ORIGIN.test(configured))) {
    return deployedApp ?? render;
  }
  return configured ?? deployedApp ?? render ?? "http://localhost:3000";
}

/**
 * Indexing is opt-in on local/preview hosts and on by default for Render
 * deployments so the public site can be discovered even without a custom
 * domain. Set `NEXT_PUBLIC_ALLOW_INDEXING=false` to opt out explicitly.
 */
export function isSearchIndexingEnabled(): boolean {
  const explicit = process.env.NEXT_PUBLIC_ALLOW_INDEXING;
  if (explicit === "true" || explicit === "1") return true;
  if (explicit === "false" || explicit === "0") return false;
  return Boolean(process.env.RENDER_EXTERNAL_URL);
}

/** Search Console HTML-tag token, independent of the rest of the public env. */
export function getGoogleSiteVerification(): string {
  return process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ?? "";
}

/** Returns the server env, or null when it is not configured (e.g. build/preview). */
export function tryGetServerEnv(): ServerEnv | null {
  try {
    return getServerEnv();
  } catch {
    return null;
  }
}

/** Returns the public env, or null when it is not configured. */
export function tryGetPublicEnv(): PublicEnv | null {
  try {
    return getPublicEnv();
  } catch {
    return null;
  }
}
