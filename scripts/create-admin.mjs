#!/usr/bin/env node
/**
 * Create the first HearLead AI super-admin account.
 *
 * Usage:
 *   node scripts/create-admin.mjs --yes --email admin@example.com [--name "Admin Name"] [--password "..."]
 *   node scripts/create-admin.mjs --yes   # uses BOOTSTRAP_ADMIN_EMAIL/PASSWORD/NAME
 *
 * Idempotent: if the super-admin already exists it exits without changes, so it
 * is safe to run as a deploy/bootstrap step.
 *
 * With no password flag or BOOTSTRAP_ADMIN_PASSWORD, a one-time random password
 * is generated and printed exactly once. Only the scrypt hash is stored in the
 * Users worksheet. Record the password in a password manager, sign in, and
 * change it via the admin password reset flow. Never commit credentials or
 * paste them into tickets/chat.
 */

import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JWT } from "google-auth-library";

const scryptAsync = promisify(scrypt);
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile?.(resolve(root, file));
  } catch {
    // Optional local env files.
  }
}

const args = new Map();
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i];
  if (arg.startsWith("--")) args.set(arg.slice(2), argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true);
}
if (!args.has("yes")) {
  console.error("Refusing to write without --yes.");
  process.exit(2);
}

// Predefined credentials can come from BOOTSTRAP_ADMIN_* (recommended for
// Render) or from explicit --email/--password flags. If no password is given a
// one-time random password is generated and printed exactly once.
const email = String(
  args.get("email") ?? process.env.BOOTSTRAP_ADMIN_EMAIL ?? "",
).trim().toLowerCase();
const name = String(
  args.get("name") ?? process.env.BOOTSTRAP_ADMIN_NAME ?? "Super Admin",
).trim();
const providedPassword =
  args.get("password") !== undefined && args.get("password") !== true
    ? String(args.get("password"))
    : String(process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "");

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error(
    "Pass --email (or set BOOTSTRAP_ADMIN_EMAIL) with a valid admin email.",
  );
  process.exit(2);
}
if (providedPassword && providedPassword.length < 12) {
  console.error(
    "The predefined admin password (--password / BOOTSTRAP_ADMIN_PASSWORD) must be at least 12 characters.",
  );
  process.exit(2);
}

const worksheets = JSON.parse(readFileSync(resolve(root, "src/lib/sheets/worksheets.json"), "utf8"));
const spreadsheetId = process.env.SHEETS_SPREADSHEET_ID ?? "";
const serviceEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? "";
const key = (process.env.GOOGLE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
if (!spreadsheetId || !serviceEmail || !key) {
  console.error("Missing SHEETS_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL or GOOGLE_PRIVATE_KEY.");
  process.exit(2);
}

const ENCODING = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function ulid(timestamp = Date.now()) {
  let time = BigInt(Math.floor(timestamp));
  let encodedTime = "";
  for (let i = 0; i < 10; i += 1) {
    encodedTime = ENCODING[Number(time % 32n)] + encodedTime;
    time /= 32n;
  }
  const bytes = randomBytes(16);
  let random = "";
  for (const byte of bytes) random += ENCODING[byte & 31];
  return encodedTime + random;
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return ["scrypt", "16384", "8", "1", salt.toString("base64"), Buffer.from(derived).toString("base64")].join("$");
}

const auth = new JWT({ email: serviceEmail, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;

async function api(path, init = {}) {
  const token = (await auth.getAccessToken()).token;
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status} ${path}: ${detail.slice(0, 300)}`);
  }
  return response.status === 204 ? undefined : response.json();
}

async function main() {
  const headers = worksheets.Users;
  const range = encodeURIComponent("Users!A:ZZ");
  const result = await api(`/values/${range}?valueRenderOption=UNFORMATTED_VALUE`);
  const rows = result.values ?? [];
  const emailIndex = headers.indexOf("email");
  const exists = rows.slice(1).some((row) => String(row[emailIndex] ?? "").trim().toLowerCase() === email);
  if (exists) {
    console.log(`Super-admin ${email} already exists; nothing to change.`);
    return;
  }

  const temporaryPassword = providedPassword || randomBytes(18).toString("base64url");
  const now = new Date().toISOString();
  const record = {
    user_id: `USR_${ulid()}`,
    name,
    email,
    role: "super_admin",
    password_hash: await hashPassword(temporaryPassword),
    password_changed_at: now,
    status: "active",
    session_version: 1,
    failed_login_count: "0",
    locked_until: "",
    created_at: now,
    created_by: "setup-script",
    updated_at: now,
    updated_by: "setup-script",
    version: "1",
  };
  const values = headers.map((header) => record[header] ?? "");
  await api("/values/Users!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS", {
    method: "POST",
    body: JSON.stringify({ values: [values] }),
  });

  console.log("Super-admin created.");
  console.log(`Email: ${email}`);
  if (providedPassword) {
    console.log("Password: the predefined BOOTSTRAP_ADMIN_PASSWORD / --password value.");
  } else {
    console.log("Temporary password (record it now; it will not be shown again):");
    console.log(temporaryPassword);
  }
  console.log("Sign in, then change the password via Forgot password / admin reset.");
  console.log("The super admin can then create the remaining admin accounts at /admin/users.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
