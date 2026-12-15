#!/usr/bin/env node
/**
 * Seed non-PII sample rows into an empty HearLead AI spreadsheet.
 *
 * Usage:
 *   node scripts/seed-sheets.mjs --yes [--create]
 *
 * Only appends to worksheets that currently contain just a header row, and only
 * writes catalogue data (brands, categories, products, settings) — never real
 * customer, lead or staff records. Requires the same Google credentials as
 * `verify-sheets.mjs`. Pass `--create` to create missing worksheets first.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { JWT } from "google-auth-library";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile?.(resolve(root, file));
  } catch {
    // File may not exist; ignore.
  }
}

const args = new Set(process.argv.slice(2));
if (!args.has("--yes")) {
  console.error("Refusing to write without --yes. This appends sample rows to the spreadsheet.");
  process.exit(2);
}
const create = args.has("--create");

const worksheets = JSON.parse(
  readFileSync(resolve(root, "src/lib/sheets/worksheets.json"), "utf8"),
);

const spreadsheetId = process.env.SHEETS_SPREADSHEET_ID ?? "";
const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? "";
const key = (process.env.GOOGLE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");

if (!spreadsheetId || !email || !key) {
  console.error("Missing SHEETS_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL or GOOGLE_PRIVATE_KEY.");
  process.exit(2);
}

const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;
const auth = new JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });

async function api(path, init = {}) {
  const token = (await auth.getAccessToken()).token;
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status} ${path}: ${detail.slice(0, 300)}`);
  }
  return response.status === 204 ? undefined : response.json();
}

async function getTitles() {
  const meta = await api("?fields=sheets.properties.title");
  return (meta.sheets ?? []).map((sheet) => sheet.properties?.title ?? "").filter(Boolean);
}

async function addSheet(title) {
  await api(":batchUpdate", {
    method: "POST",
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title } } }] }),
  });
}

async function getRows(title) {
  const range = encodeURIComponent(`${title}!A:ZZ`);
  const result = await api(`/values/${range}?valueRenderOption=UNFORMATTED_VALUE`);
  return result.values ?? [];
}

async function appendRows(title, rows) {
  const range = encodeURIComponent(`${title}!A1`);
  await api(`/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    body: JSON.stringify({ values: rows }),
  });
}

function row(headers, record) {
  return headers.map((header) => (record[header] ?? null));
}

const now = new Date().toISOString();

const samples = {
  Brands: [
    { brand_id: "BRD_SAMPLE_WIDEX", brand_name: "Widex", slug: "widex", status: "published", sort_order: "1", created_at: now, updated_at: now, version: "1" },
    { brand_id: "BRD_SAMPLE_SIGNIA", brand_name: "Signia", slug: "signia", status: "published", sort_order: "2", created_at: now, updated_at: now, version: "1" },
  ],
  Categories: [
    { category_id: "CAT_SAMPLE_BTE", category_name: "Behind-the-ear", slug: "behind-the-ear", category_type: "style", status: "published", sort_order: "1", created_at: now, updated_at: now, version: "1" },
    { category_id: "CAT_SAMPLE_RIC", category_name: "Receiver-in-canal", slug: "receiver-in-canal", category_type: "style", status: "published", sort_order: "2", created_at: now, updated_at: now, version: "1" },
  ],
  Settings: [
    { setting_key: "site.name", id: "SET_SAMPLE_SITE_NAME", setting_value: "HearLead AI", value_json: "\"HearLead AI\"", is_public: "TRUE", updated_at: now, version: "1" },
  ],
};

async function main() {
  let titles = await getTitles();
  let appended = 0;

  for (const [title, records] of Object.entries(samples)) {
    if (!titles.includes(title)) {
      if (!create) {
        console.log(`skip ${title}: worksheet missing (use --create)`);
        continue;
      }
      console.log(`+ creating worksheet "${title}"`);
      await addSheet(title);
      titles = await getTitles();
    }

    const headers = worksheets[title];
    const rows = await getRows(title);

    if (rows.length === 0) {
      await appendRows(title, [headers]);
    } else if (rows.length > 1) {
      console.log(`skip ${title}: already has data`);
      continue;
    }

    await appendRows(title, records.map((record) => row(headers, record)));
    appended += records.length;
    console.log(`+ seeded ${records.length} row(s) into "${title}"`);
  }

  console.log(appended > 0 ? `OK: seeded ${appended} sample row(s).` : "Nothing seeded.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
