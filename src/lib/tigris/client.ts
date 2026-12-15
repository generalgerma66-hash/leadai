import "server-only";

import { S3Client } from "@aws-sdk/client-s3";

import { getServerEnv, type ServerEnv } from "@/config/env";

/**
 * Tigris (S3-compatible) client configuration.
 *
 * Credentials never leave the server. The client is created lazily so importing
 * this module during build does not require a configured environment.
 */

export interface TigrisConfig {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrlBase: string;
  forcePathStyle: boolean;
}

export function getTigrisConfig(env: ServerEnv = getServerEnv()): TigrisConfig {
  return {
    bucket: env.TIGRIS_BUCKET_NAME,
    endpoint: env.TIGRIS_ENDPOINT,
    region: env.TIGRIS_REGION,
    accessKeyId: env.TIGRIS_ACCESS_KEY_ID,
    secretAccessKey: env.TIGRIS_SECRET_ACCESS_KEY,
    publicUrlBase: env.TIGRIS_PUBLIC_URL_BASE,
    forcePathStyle: env.TIGRIS_FORCE_PATH_STYLE,
  };
}

export function createS3Client(config: TigrisConfig): S3Client {
  return new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: config.forcePathStyle,
    // Tigris supports SigV4; avoid the SDK probing for region/credentials at runtime.
    maxAttempts: 3,
  });
}

export interface S3Context {
  client: S3Client;
  config: TigrisConfig;
}

let singleton: S3Context | null = null;

export function getS3(): S3Context {
  if (!singleton) {
    const config = getTigrisConfig();
    singleton = { client: createS3Client(config), config };
  }
  return singleton;
}

/** Test helper: clears the memoised client so a new environment can be read. */
export function resetS3ForTests(): void {
  singleton = null;
}
