import { describe, expect, it } from "vitest";

import { parsePublicEnv, parseServerEnv } from "@/config/env";

const validServer = {
  APP_URL: "https://hearlead.example",
  SESSION_SECRET: "s".repeat(40),
  CRON_SECRET: "c".repeat(20),
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "svc@example.iam.gserviceaccount.com",
  GOOGLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",
  SHEETS_SPREADSHEET_ID: "spreadsheet-id",
  TIGRIS_ACCESS_KEY_ID: "access-key",
  TIGRIS_SECRET_ACCESS_KEY: "secret-key",
  TIGRIS_BUCKET_NAME: "hearlead",
  TIGRIS_BUCKET_PUBLIC: "hearlead-public",
  TIGRIS_BUCKET_PRIVATE: "hearlead-private",
};

const validPublic = {
  NEXT_PUBLIC_APP_NAME: "HearLead AI",
  NEXT_PUBLIC_APP_URL: "https://hearlead.example",
  NEXT_PUBLIC_ALLOW_INDEXING: "true",
};

describe("parseServerEnv", () => {
  it("parses a valid environment and applies defaults", () => {
    const env = parseServerEnv(validServer);
    expect(env.NODE_ENV).toBe("development");
    expect(env.LOG_LEVEL).toBe("info");
    expect(env.TIGRIS_ENDPOINT).toBe("https://t3.storage.dev");
    expect(env.TIGRIS_REGION).toBe("auto");
    expect(env.FEATURE_TURNSTILE).toBe(false);
  });

  it("converts escaped newlines in the private key", () => {
    const env = parseServerEnv(validServer);
    expect(env.GOOGLE_PRIVATE_KEY).toContain("\n");
    expect(env.GOOGLE_PRIVATE_KEY).not.toContain("\\n");
  });

  it("coerces numeric and boolean values", () => {
    const env = parseServerEnv({
      ...validServer,
      LEAD_RATE_LIMIT_PER_HOUR: "9",
      FEATURE_GA4: "true",
    });
    expect(env.LEAD_RATE_LIMIT_PER_HOUR).toBe(9);
    expect(env.FEATURE_GA4).toBe(true);
  });

  it("rejects a short session secret", () => {
    expect(() => parseServerEnv({ ...validServer, SESSION_SECRET: "short" })).toThrow(
      /SESSION_SECRET/,
    );
  });

  it("rejects an invalid app url", () => {
    expect(() => parseServerEnv({ ...validServer, APP_URL: "not-a-url" })).toThrow(/APP_URL/);
  });

  it("requires the spreadsheet id", () => {
    const rest: Record<string, string> = { ...validServer };
    delete rest.SHEETS_SPREADSHEET_ID;
    expect(() => parseServerEnv(rest)).toThrow(/SHEETS_SPREADSHEET_ID/);
  });
});

describe("parsePublicEnv", () => {
  it("parses public configuration", () => {
    const env = parsePublicEnv(validPublic);
    expect(env.NEXT_PUBLIC_APP_NAME).toBe("HearLead AI");
    expect(env.NEXT_PUBLIC_ALLOW_INDEXING).toBe(true);
    expect(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBe("");
  });

  it("rejects an invalid public url", () => {
    expect(() => parsePublicEnv({ ...validPublic, NEXT_PUBLIC_APP_URL: "nope" })).toThrow(
      /NEXT_PUBLIC_APP_URL/,
    );
  });
});
