import { describe, expect, it } from "vitest";

import { createS3Client, type TigrisConfig } from "@/lib/tigris/client";
import {
  createSignedDownloadUrl,
  createSignedUploadUrl,
  getPublicUrl,
} from "@/lib/tigris/storage";

function config(overrides: Partial<TigrisConfig> = {}): TigrisConfig {
  return {
    bucket: "hearlead",
    endpoint: "https://t3.storage.dev",
    region: "auto",
    accessKeyId: "test-access-key",
    secretAccessKey: "test-secret-key",
    publicUrlBase: "",
    forcePathStyle: false,
    ...overrides,
  };
}

function context(cfg: TigrisConfig) {
  return { client: createS3Client(cfg), config: cfg };
}

describe("getPublicUrl", () => {
  it("uses a virtual-hosted URL for t3.storage.dev", () => {
    expect(getPublicUrl("products/abc.jpg", config())).toBe(
      "https://hearlead.t3.storage.dev/products/abc.jpg",
    );
  });

  it("uses path-style for custom endpoints", () => {
    expect(
      getPublicUrl("brands/logo.png", config({ endpoint: "https://s3.example.com" })),
    ).toBe("https://s3.example.com/hearlead/brands/logo.png");
  });

  it("uses the configured CDN base when provided", () => {
    expect(
      getPublicUrl("blogs/hero.webp", config({ publicUrlBase: "https://cdn.example.com/" })),
    ).toBe("https://cdn.example.com/blogs/hero.webp");
  });

  it("encodes path segments", () => {
    expect(getPublicUrl("products/a b.jpg", config())).toBe(
      "https://hearlead.t3.storage.dev/products/a%20b.jpg",
    );
  });
});

describe("signed URLs", () => {
  it("creates a presigned download URL without network access", async () => {
    const cfg = config();
    const result = await createSignedDownloadUrl(
      "documents/report.pdf",
      { expiresInSeconds: 120 },
      context(cfg),
    );
    expect(result.expiresInSeconds).toBe(120);
    expect(result.url).toContain("documents/report.pdf");
    expect(result.url).toContain("X-Amz-Signature");
  });

  it("clamps out-of-range expiries", async () => {
    const cfg = config();
    const tooLong = await createSignedDownloadUrl("documents/a.pdf", { expiresInSeconds: 99999999 }, context(cfg));
    expect(tooLong.expiresInSeconds).toBe(7 * 24 * 60 * 60);
    const tooShort = await createSignedUploadUrl(
      { key: "documents/b.pdf", contentType: "application/pdf", expiresInSeconds: 0 },
      context(cfg),
    );
    expect(tooShort.expiresInSeconds).toBe(1);
  });

  it("creates a presigned upload URL", async () => {
    const result = await createSignedUploadUrl(
      { key: "brochures/catalogue.pdf", contentType: "application/pdf" },
      context(config()),
    );
    expect(result.url).toContain("brochures/catalogue.pdf");
    expect(result.url).toContain("X-Amz-Signature");
  });
});
