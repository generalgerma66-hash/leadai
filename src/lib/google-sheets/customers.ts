import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Customers` worksheet repository (converted customers). */

export interface CustomerRow {
  customer_id: string;
  lead_id?: string;
  name: string;
  mobile: string;
  email?: string;
  address_line1?: string;
  address_line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  primary_product_id?: string;
  purchase_date?: string;
  invoice_number?: string;
  invoice_media_id?: string;
  warranty_until?: string;
  assigned_audiologist_id?: string;
  status?: string;
  consent_to_contact?: string;
  notes_summary?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const CUSTOMERS_SHEET = "Customers" as const;
export const CUSTOMERS_ID_COLUMN = "customer_id" as const;

export function createCustomersRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<CustomerRow> {
  return createRepository<CustomerRow>(api, {
    worksheet: CUSTOMERS_SHEET,
    idColumn: CUSTOMERS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findCustomerByMobile(
  repository: SheetRepository<CustomerRow>,
  mobile: string,
): Promise<CustomerRow | undefined> {
  return repository.findOne((customer) => customer.mobile === mobile);
}
