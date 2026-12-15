#!/usr/bin/env node
/**
 * Verify (and optionally create) the HearLead AI worksheet structure.
 *
 * Usage:
 *   node scripts/verify-sheets.mjs          # verify only
 *   node scripts/verify-sheets.mjs --create # create missing sheets + headers
 *
 * Requires SHEETS_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL and
 * GOOGLE_PRIVATE_KEY in the environment or in .env.local / .env.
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

const create = process.argv.includes("--create");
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
const auth = new JWT({
  email,
  key,
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});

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

async function getHeaderRow(title) {
  const range = encodeURIComponent(`${title}!1:1`);
  const result = await api(`/values/${range}?valueRenderOption=UNFORMATTED_VALUE`);
  return (result.values?.[0] ?? []).map((cell) => String(cell).trim());
}

async function writeHeaderRow(title, headers) {
  const range = encodeURIComponent(`${title}!A1`);
  await api(`/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [headers] }),
  });
}

function compare(expected, actual) {
  const missing = expected.filter((header) => !actual.includes(header));
  const unexpected = actual.filter((header) => !expected.includes(header));
  const orderMismatch =
    missing.length === 0 &&
    unexpected.length === 0 &&
    (actual.length !== expected.length || actual.some((header, i) => header !== expected[i]));
  return { missing, unexpected, orderMismatch, ok: missing.length === 0 && !unexpected.length && !orderMismatch };
}

async function main() {
  console.log(`Verifying ${Object.keys(worksheets).length} worksheets in spreadsheet …${spreadsheetId.slice(-6)}`);

  let titles = await getTitles();
  const problems = [];

  for (const [title, headers] of Object.entries(worksheets)) {
    if (!titles.includes(title)) {
      if (create) {
        console.log(`+ creating worksheet "${title}"`);
        await addSheet(title);
        titles = await getTitles();
      } else {
        problems.push(`missing worksheet: ${title}`);
        continue;
      }
    }

    const actual = await getHeaderRow(title);
    if (actual.length === 0) {
      if (create) {
        console.log(`+ writing headers for "${title}"`);
        await writeHeaderRow(title, headers);
      } else {
        problems.push(`empty worksheet: ${title}`);
      }
      continue;
    }

    const result = compare(headers, actual);
    if (!result.ok) {
      problems.push(
        `header mismatch in "${title}"` +
          (result.missing.length ? ` missing=[${result.missing.join(", ")}]` : "") +
          (result.unexpected.length ? ` unexpected=[${result.unexpected.join(", ")}]` : "") +
          (result.orderMismatch ? " (wrong order)" : ""),
      );
    }
  }

  const extra = titles.filter((title) => !(title in worksheets));
  if (extra.length) {
    console.log(`note: extra worksheets present: ${extra.join(", ")}`);
  }

  if (problems.length === 0) {
    console.log("OK: all worksheets and headers match the schema.");
    return;
  }

  console.error(`\nFound ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
