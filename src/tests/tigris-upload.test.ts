import { describe, expect, it, vi } from "vitest";

import { ValidationError } from "@/lib/errors";
import type { TigrisConfig } from "@/lib/tigris/client";

vi.mock("@/lib/tigris/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tigris/storage")>();
  return { ...actual, putObject: vi.fn(async () => undefined) };
});

import { putObject } from "@/lib/tigris/storage";
import {
  FOLDER_POLICIES,
  buildStorageKey,
  resolveFolder,
  sanitizeOriginalFileName,
  sniffMime,
  storeFile,
  validateUpload,
  type UploadFileLike,
} from "@/lib/tigris/upload";

const config: TigrisConfig = {
  bucket: "hearlead",
  endpoint: "https://t3.storage.dev",
  region: "auto",
  accessKeyId: "a",
  secretAccessKey: "b",
  publicUrlBase: "",
  forcePathStyle: false,
};

const jpegHead = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0, 0, 0, 0]);
const pngHead = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
const webpHead = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0]);
const avifHead = Uint8Array.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0]);
const pdfHead = new TextEncoder().encode("%PDF-1.7\n");

function fakeFile(data: Uint8Array, type: string, name: string): UploadFileLike {
  return {
    name,
    type,
    size: data.length,
    slice(start = 0, end = data.length) {
      const part = data.slice(start, end);
      return {
        arrayBuffer: async () => part.buffer.slice(part.byteOffset, part.byteOffset + part.byteLength),
      };
    },
    async arrayBuffer() {
      return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    },
  };
}

describe("sniffMime", () => {
  it("detects supported formats from magic bytes", () => {
    expect(sniffMime(jpegHead)).toBe("image/jpeg");
    expect(sniffMime(pngHead)).toBe("image/png");
    expect(sniffMime(webpHead)).toBe("image/webp");
    expect(sniffMime(avifHead)).toBe("image/avif");
    expect(sniffMime(pdfHead)).toBe("application/pdf");
  });

  it("returns undefined for unknown content", () => {
    expect(sniffMime(new TextEncoder().encode("<svg></svg>"))).toBeUndefined();
  });
});

describe("validateUpload", () => {
  it("accepts a matching image for a public folder", () => {
    const result = validateUpload({
      folder: "products",
      mimeType: "image/jpeg",
      sizeBytes: 1024,
      head: jpegHead,
    });
    expect(result.visibility).toBe("public");
    expect(result.extension).toBe("jpg");
    expect(result.contentType).toBe("image/jpeg");
  });

  it("rejects an unsupported folder", () => {
    expect(() =>
      validateUpload({ folder: "../etc", mimeType: "image/jpeg", sizeBytes: 10, head: jpegHead }),
    ).toThrow(ValidationError);
    expect(() => resolveFolder("secrets")).toThrow(ValidationError);
  });

  it("rejects an unsupported MIME type", () => {
    expect(() =>
      validateUpload({ folder: "products", mimeType: "image/svg+xml", sizeBytes: 10 }),
    ).toThrow(ValidationError);
  });

  it("rejects oversized files", () => {
    expect(() =>
      validateUpload({
        folder: "products",
        mimeType: "image/png",
        sizeBytes: FOLDER_POLICIES.products.maxBytes + 1,
      }),
    ).toThrow(/too large/i);
  });

  it("enforces per-folder types (PDF only for documents)", () => {
    expect(() =>
      validateUpload({ folder: "products", mimeType: "application/pdf", sizeBytes: 10, head: pdfHead }),
    ).toThrow(ValidationError);

    const doc = validateUpload({
      folder: "documents",
      mimeType: "application/pdf",
      sizeBytes: 10,
      head: pdfHead,
    });
    expect(doc.visibility).toBe("private");
    expect(doc.extension).toBe("pdf");
  });

  it("detects content that does not match the declared type", () => {
    expect(() =>
      validateUpload({ folder: "products", mimeType: "image/jpeg", sizeBytes: 10, head: pngHead }),
    ).toThrow(/does not match/i);

    expect(() =>
      validateUpload({
        folder: "products",
        mimeType: "image/png",
        sizeBytes: 10,
        head: new TextEncoder().encode("not an image"),
      }),
    ).toThrow(ValidationError);
  });

  it("rejects empty files", () => {
    expect(() =>
      validateUpload({ folder: "products", mimeType: "image/png", sizeBytes: 0 }),
    ).toThrow(/empty/i);
  });
});

describe("buildStorageKey", () => {
  it("creates random, folder-scoped keys and ignores filenames", () => {
    const key = buildStorageKey("products", "png");
    expect(key).toMatch(/^products\/[0-9A-HJKMNP-TV-Z]{26}\.png$/);
    expect(key).not.toContain("..");
    expect(key).not.toContain("evil");
  });

  it("sanitises original filenames for display only", () => {
    expect(sanitizeOriginalFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeOriginalFileName("C:\\temp\\photo.png")).toBe("photo.png");
    expect(sanitizeOriginalFileName("")).toBe("file");
  });
});

describe("storeFile", () => {
  it("uploads validated bytes and returns metadata", async () => {
    vi.mocked(putObject).mockClear();
    const data = new Uint8Array([...pngHead, 1, 2, 3, 4]);
    const stored = await storeFile(fakeFile(data, "image/png", "../../evil.png"), "products", {
      ctx: { client: {} as never, config },
    });

    expect(stored.key).toMatch(/^products\/[0-9A-HJKMNP-TV-Z]{26}\.png$/);
    expect(stored.visibility).toBe("public");
    expect(stored.bucket).toBe("hearlead");
    expect(stored.originalFileName).toBe("evil.png");
    expect(stored.checksumSha256).toHaveLength(64);
    expect(stored.publicUrl).toContain(".t3.storage.dev/");
    expect(putObject).toHaveBeenCalledTimes(1);
  });

  it("does not produce a public URL for private documents", async () => {
    const stored = await storeFile(fakeFile(pdfHead, "application/pdf", "invoice.pdf"), "documents", {
      ctx: { client: {} as never, config },
    });
    expect(stored.visibility).toBe("private");
    expect(stored.publicUrl).toBeUndefined();
  });

  it("rejects spoofed content before uploading", async () => {
    vi.mocked(putObject).mockClear();
    await expect(
      storeFile(fakeFile(pdfHead, "image/png", "fake.png"), "products", {
        ctx: { client: {} as never, config },
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(putObject).not.toHaveBeenCalled();
  });
});
