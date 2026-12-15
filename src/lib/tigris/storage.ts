import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { getS3, type S3Context, type TigrisConfig } from "./client";

/**
 * Low-level Tigris object helpers.
 *
 * Every function accepts an explicit `S3Context` (client + config) so it can be
 * unit-tested without touching real credentials. Server callers omit it and the
 * memoised client from `client.ts` is used.
 */

export const MIN_SIGNED_URL_SECONDS = 1;
export const MAX_SIGNED_URL_SECONDS = 7 * 24 * 60 * 60;

function clampExpiry(seconds: number | undefined, fallback: number): number {
  const value = Math.trunc(seconds ?? fallback);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_SIGNED_URL_SECONDS, Math.max(MIN_SIGNED_URL_SECONDS, value));
}

function encodeKeyPath(key: string): string {
  return key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/** Base origin that serves public objects (CDN override, virtual-host or path style). */
export function resolvePublicBase(config: TigrisConfig): string {
  const custom = config.publicUrlBase.trim();
  if (custom) return custom.replace(/\/+$/, "");

  const endpoint = new URL(config.endpoint);
  const virtualHost = !config.forcePathStyle && endpoint.hostname.endsWith("t3.storage.dev");
  if (virtualHost) {
    return `${endpoint.protocol}//${config.bucket}.${endpoint.hostname}`;
  }
  return `${endpoint.origin}/${config.bucket}`;
}

/** Stable public URL for an approved public asset. Private keys must not use this. */
export function getPublicUrl(key: string, config?: TigrisConfig): string {
  const cfg = config ?? getS3().config;
  return `${resolvePublicBase(cfg)}/${encodeKeyPath(key)}`;
}

export interface PutObjectInput {
  key: string;
  body: Uint8Array;
  contentType: string;
  cacheControl?: string;
  contentDisposition?: string;
  metadata?: Record<string, string>;
}

export async function putObject(
  input: PutObjectInput,
  ctx: S3Context = getS3(),
): Promise<void> {
  await ctx.client.send(
    new PutObjectCommand({
      Bucket: ctx.config.bucket,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
      CacheControl: input.cacheControl,
      ContentDisposition: input.contentDisposition,
      Metadata: input.metadata,
    }),
  );
}

export async function deleteObject(key: string, ctx: S3Context = getS3()): Promise<void> {
  await ctx.client.send(
    new DeleteObjectCommand({ Bucket: ctx.config.bucket, Key: key }),
  );
}

export interface SignedUrlOptions {
  expiresInSeconds?: number;
  /** Force a download filename (RFC 6266) for private documents. */
  responseContentDisposition?: string;
}

export interface SignedUrlResult {
  url: string;
  expiresInSeconds: number;
}

export async function createSignedDownloadUrl(
  key: string,
  options: SignedUrlOptions = {},
  ctx: S3Context = getS3(),
): Promise<SignedUrlResult> {
  const expiresInSeconds = clampExpiry(options.expiresInSeconds, 300);
  const command = new GetObjectCommand({
    Bucket: ctx.config.bucket,
    Key: key,
    ResponseContentDisposition: options.responseContentDisposition,
  });
  const url = await getSignedUrl(ctx.client, command, { expiresIn: expiresInSeconds });
  return { url, expiresInSeconds };
}

export interface SignedUploadInput {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}

export async function createSignedUploadUrl(
  input: SignedUploadInput,
  ctx: S3Context = getS3(),
): Promise<SignedUrlResult> {
  const expiresInSeconds = clampExpiry(input.expiresInSeconds, 900);
  const command = new PutObjectCommand({
    Bucket: ctx.config.bucket,
    Key: input.key,
    ContentType: input.contentType,
  });
  const url = await getSignedUrl(ctx.client, command, { expiresIn: expiresInSeconds });
  return { url, expiresInSeconds };
}
