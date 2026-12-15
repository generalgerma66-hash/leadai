import "server-only";

import { createHash } from "node:crypto";

import { ValidationError } from "@/lib/errors";
import { createUlid } from "@/lib/utils/id";

import { getS3, type S3Context } from "./client";
import { getPublicUrl, putObject } from "./storage";

/**
 * Upload validation and orchestration.
 *
 * Security rules:
 * - Folder must be one of the allow-listed storage folders.
 * - MIME type and extension are derived from the bytes, never the client string.
 * - Object keys are random ULIDs; the original filename is never used for a key.
 * - Private (customer) documents are only ever exposed through signed URLs.
 */

export type Visibility = "public" | "private";

export const STORAGE_FOLDERS = [
  "products",
  "brands",
  "blogs",
  "brochures",
  "documents",
] as const;

export type StorageFolder = (typeof STORAGE_FOLDERS)[number];

const MB = 1024 * 1024;

const IMAGE_MIMES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const PDF_MIMES: Record<string, string> = {
  "application/pdf": "pdf",
};

export interface FolderPolicy {
  visibility: Visibility;
  maxBytes: number;
  mimes: Record<string, string>;
}

export const FOLDER_POLICIES: Record<StorageFolder, FolderPolicy> = {
  products: { visibility: "public", maxBytes: 5 * MB, mimes: IMAGE_MIMES },
  brands: { visibility: "public", maxBytes: 2 * MB, mimes: IMAGE_MIMES },
  blogs: { visibility: "public", maxBytes: 5 * MB, mimes: IMAGE_MIMES },
  brochures: { visibility: "public", maxBytes: 15 * MB, mimes: PDF_MIMES },
  documents: { visibility: "private", maxBytes: 15 * MB, mimes: PDF_MIMES },
};

export interface UploadFileLike {
  name: string;
  type: string;
  size: number;
  slice(start?: number, end?: number): { arrayBuffer(): Promise<ArrayBuffer> };
  arrayBuffer(): Promise<ArrayBuffer>;
}

export function isStorageFolder(value: string): value is StorageFolder {
  return (STORAGE_FOLDERS as readonly string[]).includes(value);
}

export function resolveFolder(value: string): StorageFolder {
  if (!isStorageFolder(value)) {
    throw new ValidationError(
      `Unsupported upload folder. Allowed: ${STORAGE_FOLDERS.join(", ")}`,
    );
  }
  return value;
}

function normaliseMime(value: string): string {
  const base = value.toLowerCase().split(";")[0]?.trim() ?? "";
  if (base === "image/jpg" || base === "image/pjpeg") return "image/jpeg";
  if (base === "application/x-pdf") return "application/pdf";
  return base;
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

/** Detect a supported MIME type from the leading bytes of a file. */
export function sniffMime(head: Uint8Array): string | undefined {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    return "image/png";
  }
  if (head.length >= 12 && ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (head.length >= 12 && ascii(head, 4, 8) === "ftyp") {
    const brand = ascii(head, 8, 12);
    if (brand === "avif" || brand === "avis") return "image/avif";
  }
  if (head.length >= 5 && ascii(head, 0, 5) === "%PDF-") {
    return "application/pdf";
  }
  return undefined;
}

export interface UploadCandidate {
  folder: string;
  mimeType: string;
  sizeBytes: number;
  head?: Uint8Array;
}

export interface ValidatedUpload {
  folder: StorageFolder;
  visibility: Visibility;
  contentType: string;
  extension: string;
  sizeBytes: number;
}

export function validateUpload(candidate: UploadCandidate): ValidatedUpload {
  const folder = resolveFolder(candidate.folder);
  const policy = FOLDER_POLICIES[folder];
  const contentType = normaliseMime(candidate.mimeType);

  if (!policy.mimes[contentType]) {
    throw new ValidationError(`This file type is not allowed for ${folder}.`);
  }

  if (!Number.isFinite(candidate.sizeBytes) || candidate.sizeBytes <= 0) {
    throw new ValidationError("The selected file is empty.");
  }

  if (candidate.sizeBytes > policy.maxBytes) {
    throw new ValidationError(
      `File is too large. Maximum size is ${Math.round(policy.maxBytes / MB)} MB.`,
    );
  }

  if (candidate.head && candidate.head.length > 0) {
    const detected = sniffMime(candidate.head);
    if (!detected) {
      throw new ValidationError("The file content could not be verified as an allowed type.");
    }
    if (detected !== contentType) {
      throw new ValidationError("The file content does not match its declared type.");
    }
  }

  return {
    folder,
    visibility: policy.visibility,
    contentType,
    extension: policy.mimes[contentType]!,
    sizeBytes: candidate.sizeBytes,
  };
}

/** Random, traversal-safe object key. The filename is intentionally ignored. */
export function buildStorageKey(folder: StorageFolder, extension: string): string {
  const safeExtension = extension.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 8);
  if (!safeExtension) {
    throw new ValidationError("Could not determine a safe file extension.");
  }
  return `${folder}/${createUlid()}.${safeExtension}`;
}

/** Keep a display-only filename; strips directories and control characters. */
export function sanitizeOriginalFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200);
  return cleaned.length > 0 ? cleaned : "file";
}

async function readHead(file: UploadFileLike, bytes = 16): Promise<Uint8Array> {
  const slice = file.slice(0, bytes);
  return new Uint8Array(await slice.arrayBuffer());
}

export interface PreparedUpload extends ValidatedUpload {
  key: string;
  originalFileName: string;
}

export async function prepareUpload(
  file: UploadFileLike,
  folder: string,
): Promise<PreparedUpload> {
  const head = await readHead(file);
  const validated = validateUpload({
    folder,
    mimeType: file.type,
    sizeBytes: file.size,
    head,
  });
  return {
    ...validated,
    key: buildStorageKey(validated.folder, validated.extension),
    originalFileName: sanitizeOriginalFileName(file.name),
  };
}

export interface StoredUpload {
  key: string;
  bucket: string;
  folder: StorageFolder;
  visibility: Visibility;
  contentType: string;
  sizeBytes: number;
  originalFileName: string;
  checksumSha256: string;
  publicUrl?: string;
}

export interface StoreFileOptions {
  ctx?: S3Context;
}

export async function storeFile(
  file: UploadFileLike,
  folder: string,
  options: StoreFileOptions = {},
): Promise<StoredUpload> {
  const prepared = await prepareUpload(file, folder);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
  const ctx = options.ctx ?? getS3();

  await putObject(
    {
      key: prepared.key,
      body: bytes,
      contentType: prepared.contentType,
      cacheControl:
        prepared.visibility === "public"
          ? "public, max-age=31536000, immutable"
          : "private, no-store",
      contentDisposition:
        prepared.visibility === "private" ? "attachment" : undefined,
      metadata: { "checksum-sha256": checksumSha256 },
    },
    ctx,
  );

  return {
    key: prepared.key,
    bucket: ctx.config.bucket,
    folder: prepared.folder,
    visibility: prepared.visibility,
    contentType: prepared.contentType,
    sizeBytes: bytes.byteLength,
    originalFileName: prepared.originalFileName,
    checksumSha256,
    publicUrl:
      prepared.visibility === "public" ? getPublicUrl(prepared.key, ctx.config) : undefined,
  };
}
