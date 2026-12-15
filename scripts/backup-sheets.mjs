#!/usr/bin/env node
/**
 * Export every worksheet to a gzipped JSON backup in the private Tigris
 * `backups/` prefix.
 *
 * Usage:
 *   node scripts/backup-sheets.mjs --yes
 *
 * Requires the same Google Sheets credentials as verify-sheets.mjs plus
 * TIGRIS_ACCESS_KEY_ID, TIGRIS_SECRET_ACCESS_KEY and TIGRIS_BUCKET_NAME.
 */

import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { JWT } from "google-auth-library";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile?.(resolve(root, file));
  } catch {
    // Optional local env files.
  }
}

if (!process.argv.includes("--yes")) {
  console.error("Refusing to run without --yes.");
  process.exit(2);
}

const spreadsheetId = process.env.SHEETS_SPREADSHEET_ID ?? "";
const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? "";
const key = (process.env.GOOGLE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
const bucket = process.env.TIGRIS_BUCKET_NAME ?? "";
const accessKeyId = process.env.TIGRIS_ACCESS_KEY_ID ?? "";
const secretAccessKey = process.env.TIGRIS_SECRET_ACCESS_KEY ?? "";
if (!spreadsheetId || !email || !key || !bucket || !accessKeyId || !secretAccessKey) {
  console.error("Missing Sheets or Tigris configuration in the environment.");
  process.exit(2);
}

const worksheets = JSON.parse(readFileSync(resolve(root, "src/lib/sheets/worksheets.json"), "utf8"));
const auth = new JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;

async function api(path, init = {}) {
  const token = (await auth.getAccessToken()).token;
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status} ${path}: ${detail.slice(0, 300)}`);
  }
  return response.json();
}

async function main() {
  const exported = {};
  for (const title of Object.keys(worksheets)) {
    const range = encodeURIComponent(`${title}!A:ZZ`);
    const result = await api(`/values/${range}?valueRenderOption=UNFORMATTED_VALUE`);
    exported[title] = result.values ?? [];
  }

  const exportedAt = new Date();
  const payload = gzipSync(JSON.stringify({ exportedAt: exportedAt.toISOString(), worksheets: exported }));
  const stamp = exportedAt.toISOString().replace(/[:.]/g, "-");
  const objectKey = `backups/${stamp}/sheets.json.gz`;

  const client = new S3Client({
    region: process.env.TIGRIS_REGION || "auto",
    endpoint: process.env.TIGRIS_ENDPOINT || "https://t3.storage.dev",
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: process.env.TIGRIS_FORCE_PATH_STYLE === "true" || process.env.TIGRIS_FORCE_PATH_STYLE === "1",
    maxAttempts: 3,
  });
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: payload,
      ContentType: "application/json",
      ContentEncoding: "gzip",
      CacheControl: "private, no-store",
      Metadata: { source: "hearlead-backup-script" },
    }),
  );
  console.log(`Backup written to s3://${bucket}/${objectKey} (${payload.length} bytes).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
