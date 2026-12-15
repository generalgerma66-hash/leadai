import "server-only";

import { assertPermission, type Principal } from "@/lib/auth/guards";
import { recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { NotFoundError } from "@/lib/errors";
import { logger } from "@/lib/logging";
import {
  createSignedDownloadUrl,
  deleteObject,
  getPublicUrl,
  type SignedUrlOptions,
  type SignedUrlResult,
} from "@/lib/tigris/storage";
import {
  storeFile,
  type StoredUpload,
  type UploadFileLike,
  type Visibility,
} from "@/lib/tigris/upload";
import { createId } from "@/lib/utils/id";

import { createSheetMediaStore } from "./media.repository";
import type { MediaDownload, MediaRecord, MediaRow, MediaStore } from "./media.types";

/**
 * Media service: uploads a validated file to Tigris, records its metadata in the
 * `Media` worksheet, and serves public URLs or short-lived signed URLs.
 *
 * All entry points enforce RBAC server-side (`media:write` to mutate,
 * `media:read` to access). Dependencies are injectable for tests.
 */

export interface MediaServiceDeps {
  store?: MediaStore;
  audits?: AuditRepository;
  storeObject?: (file: UploadFileLike, folder: string) => Promise<StoredUpload>;
  deleteObject?: (key: string) => Promise<void>;
  signDownload?: (key: string, options?: SignedUrlOptions) => Promise<SignedUrlResult>;
  publicUrl?: (key: string) => string;
  now?: () => number;
  createMediaId?: (timestamp?: number) => string;
}

interface ResolvedDeps {
  store: MediaStore;
  storeObject: (file: UploadFileLike, folder: string) => Promise<StoredUpload>;
  deleteObject: (key: string) => Promise<void>;
  signDownload: (key: string, options?: SignedUrlOptions) => Promise<SignedUrlResult>;
  publicUrl: (key: string) => string;
  now: () => number;
  createMediaId: (timestamp?: number) => string;
}

function resolveDeps(deps: MediaServiceDeps): ResolvedDeps {
  return {
    store: deps.store ?? createSheetMediaStore(),
    storeObject: deps.storeObject ?? ((file, folder) => storeFile(file, folder)),
    deleteObject: deps.deleteObject ?? ((key) => deleteObject(key)),
    signDownload:
      deps.signDownload ?? ((key, options) => createSignedDownloadUrl(key, options)),
    publicUrl: deps.publicUrl ?? ((key) => getPublicUrl(key)),
    now: deps.now ?? (() => Date.now()),
    createMediaId: deps.createMediaId ?? ((timestamp) => createId("MED", timestamp)),
  };
}

function asVisibility(value: string): Visibility {
  return value === "private" ? "private" : "public";
}

function toRecord(row: MediaRow): MediaRecord {
  const visibility = asVisibility(row.visibility);
  return {
    id: row.id,
    key: row.storage_key,
    url: visibility === "public" && row.url ? row.url : undefined,
    visibility,
    folder: row.folder,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes) || 0,
    originalFileName: row.original_filename,
    createdAt: row.created_at,
  };
}

function isActive(row: MediaRow | undefined): row is MediaRow {
  return Boolean(row) && row!.status !== "deleted" && !row!.archived_at;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface SaveMediaInput {
  folder: string;
  file: UploadFileLike;
}

export async function saveMedia(
  principal: Principal,
  input: SaveMediaInput,
  deps: MediaServiceDeps = {},
): Promise<MediaRecord> {
  assertPermission(principal, "media:write");
  const d = resolveDeps(deps);

  const stored = await d.storeObject(input.file, input.folder);
  const nowMs = d.now();
  const nowIso = new Date(nowMs).toISOString();

  const row: MediaRow = {
    id: d.createMediaId(nowMs),
    storage_key: stored.key,
    bucket: stored.bucket,
    visibility: stored.visibility,
    url: stored.publicUrl ?? "",
    original_filename: stored.originalFileName,
    mime_type: stored.contentType,
    size_bytes: String(stored.sizeBytes),
    folder: stored.folder,
    checksum_sha256: stored.checksumSha256,
    uploaded_by: principal.id,
    status: "active",
    created_at: nowIso,
    updated_at: nowIso,
    version: 1,
  };

  try {
    const saved = await d.store.create(row);
    await recordAuditEvent(
      {
        actor: principal as Principal & { email?: string },
        action: "media.uploaded",
        entityType: "media",
        entityId: saved.id,
        summary: "Media uploaded",
        changes: { folder: saved.folder, visibility: saved.visibility, mimeType: saved.mime_type },
      },
      { repository: deps.audits, now: d.now },
    );
    return toRecord(saved);
  } catch (error) {
    // Persisting metadata failed: remove the orphaned object so storage and the
    // sheet do not drift.
    try {
      await d.deleteObject(stored.key);
    } catch (cleanupError) {
      logger.warn("Failed to clean up orphaned upload", {
        key: stored.key,
        error: errorMessage(cleanupError),
      });
    }
    throw error;
  }
}

export async function deleteMedia(
  principal: Principal,
  mediaId: string,
  deps: MediaServiceDeps = {},
): Promise<{ id: string; key: string }> {
  assertPermission(principal, "media:write");
  const d = resolveDeps(deps);

  const row = await d.store.findById(mediaId);
  if (!isActive(row)) {
    throw new NotFoundError("Asset not found");
  }

  try {
    await d.deleteObject(row.storage_key);
  } catch (error) {
    // Metadata is archived regardless so the asset disappears from the app; an
    // orphaned object is preferable to a broken reference.
    logger.warn("Failed to delete Tigris object", {
      key: row.storage_key,
      error: errorMessage(error),
    });
  }

  await d.store.archive(row.id, new Date(d.now()).toISOString());
  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action: "media.deleted",
      entityType: "media",
      entityId: row.id,
      summary: "Media deleted",
      changes: { folder: row.folder, visibility: row.visibility },
    },
    { repository: deps.audits, now: d.now },
  );
  return { id: row.id, key: row.storage_key };
}

export async function getMediaDownload(
  principal: Principal,
  mediaId: string,
  deps: MediaServiceDeps = {},
): Promise<MediaDownload> {
  assertPermission(principal, "media:read");
  const d = resolveDeps(deps);

  const row = await d.store.findById(mediaId);
  if (!isActive(row)) {
    throw new NotFoundError("Asset not found");
  }

  const media = toRecord(row);

  if (asVisibility(row.visibility) === "public") {
    const url = row.url && row.url.length > 0 ? row.url : d.publicUrl(row.storage_key);
    return { url, signed: false, media };
  }

  const signed = await d.signDownload(row.storage_key, {
    expiresInSeconds: 300,
    responseContentDisposition: "attachment",
  });
  return {
    url: signed.url,
    signed: true,
    expiresInSeconds: signed.expiresInSeconds,
    media,
  };
}

/** Upload a replacement and retire the previous asset (object + metadata). */
export async function replaceMedia(
  principal: Principal,
  previousId: string,
  input: SaveMediaInput,
  deps: MediaServiceDeps = {},
): Promise<MediaRecord> {
  assertPermission(principal, "media:write");
  const d = resolveDeps(deps);

  const previous = await d.store.findById(previousId);
  if (!isActive(previous)) {
    throw new NotFoundError("Asset not found");
  }

  const next = await saveMedia(principal, input, deps);

  try {
    await d.deleteObject(previous.storage_key);
  } catch (error) {
    logger.warn("Failed to delete replaced Tigris object", {
      key: previous.storage_key,
      error: errorMessage(error),
    });
  }
  await d.store.archive(previous.id, new Date(d.now()).toISOString());

  return next;
}

export interface ListMediaOptions {
  folder?: string;
  includeDeleted?: boolean;
}

export async function listMedia(
  principal: Principal,
  options: ListMediaOptions = {},
  deps: MediaServiceDeps = {},
): Promise<MediaRecord[]> {
  assertPermission(principal, "media:read");
  const d = resolveDeps(deps);

  const rows = await d.store.list();
  return rows
    .filter(
      (row) =>
        (options.includeDeleted || (row.status !== "deleted" && !row.archived_at)) &&
        (options.folder === undefined || row.folder === options.folder),
    )
    .map(toRecord);
}
