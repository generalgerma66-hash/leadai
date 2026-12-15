import type { Visibility } from "@/lib/tigris/upload";

/** `Media` worksheet row (metadata for a Tigris object). */
export interface MediaRow {
  id: string;
  storage_key: string;
  bucket: string;
  visibility: string;
  url?: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number | string;
  width?: number | string;
  height?: number | string;
  alt_text?: string;
  caption?: string;
  folder: string;
  checksum_sha256?: string;
  uploaded_by: string;
  status: string;
  created_at: string;
  updated_at: string;
  version?: number | string;
  archived_at?: string;
}

/** Public shape returned to clients (no credentials, no bucket internals). */
export interface MediaRecord {
  id: string;
  key: string;
  url?: string;
  visibility: Visibility;
  folder: string;
  mimeType: string;
  sizeBytes: number;
  originalFileName: string;
  createdAt: string;
}

export interface MediaDownload {
  url: string;
  signed: boolean;
  expiresInSeconds?: number;
  media: MediaRecord;
}

/**
 * Persistence boundary for media metadata. The default implementation writes to
 * the `Media` worksheet; tests substitute an in-memory store.
 */
export interface MediaStore {
  create(row: MediaRow): Promise<MediaRow>;
  findById(id: string): Promise<MediaRow | undefined>;
  findByKey(key: string): Promise<MediaRow | undefined>;
  list(): Promise<MediaRow[]>;
  archive(id: string, at: string): Promise<MediaRow>;
}
