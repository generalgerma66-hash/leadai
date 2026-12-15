import { afterEach, describe, expect, it, vi } from "vitest";

import { getPublicSiteUrl, isSearchIndexingEnabled } from "@/config/env";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getPublicSiteUrl", () => {
  it("prefers the configured public URL", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://hearlead.example");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://hearlead-ai.onrender.com");
    vi.stubEnv("APP_URL", "https://hearlead.example");

    expect(getPublicSiteUrl()).toBe("https://hearlead.example");
  });

  it("uses Render's injected URL when the public URL is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://hearlead-ai.onrender.com/");
    vi.stubEnv("APP_URL", "");

    expect(getPublicSiteUrl()).toBe("https://hearlead-ai.onrender.com");
  });

  it("ignores a stale localhost public URL on Render", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://hearlead-ai.onrender.com");
    vi.stubEnv("APP_URL", "http://localhost:3000");

    expect(getPublicSiteUrl()).toBe("https://hearlead-ai.onrender.com");
  });

  it("prefers a non-local APP_URL over Render's URL", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://hearlead-ai.onrender.com");
    vi.stubEnv("APP_URL", "https://hearlead.example");

    expect(getPublicSiteUrl()).toBe("https://hearlead.example");
  });

  it("falls back to APP_URL and then localhost", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("RENDER_EXTERNAL_URL", "");
    vi.stubEnv("APP_URL", "https://staging.hearlead.example");
    expect(getPublicSiteUrl()).toBe("https://staging.hearlead.example");

    vi.stubEnv("APP_URL", "");
    expect(getPublicSiteUrl()).toBe("http://localhost:3000");
  });
});

describe("isSearchIndexingEnabled", () => {
  it("honours an explicit flag", () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "false");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://hearlead-ai.onrender.com");
    expect(isSearchIndexingEnabled()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "true");
    expect(isSearchIndexingEnabled()).toBe(true);
  });

  it("defaults to indexing on Render when the flag is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "");
    vi.stubEnv("RENDER_EXTERNAL_URL", "https://hearlead-ai.onrender.com");

    expect(isSearchIndexingEnabled()).toBe(true);
  });

  it("stays disabled off-platform when the flag is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "");
    vi.stubEnv("RENDER_EXTERNAL_URL", "");

    expect(isSearchIndexingEnabled()).toBe(false);
  });
});
