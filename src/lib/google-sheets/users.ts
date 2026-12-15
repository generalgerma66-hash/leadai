import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Users` worksheet repository (staff accounts, roles, lockout). */

export interface UserRow {
  user_id: string;
  name: string;
  email: string;
  mobile?: string;
  role: string;
  password_hash: string;
  password_changed_at?: string;
  status: string;
  session_version?: number | string;
  last_login_at?: string;
  failed_login_count?: number | string;
  locked_until?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const USERS_SHEET = "Users" as const;
export const USERS_ID_COLUMN = "user_id" as const;

export function createUsersRepository(api: SheetsApi = getSheetsClient()): SheetRepository<UserRow> {
  return createRepository<UserRow>(api, {
    worksheet: USERS_SHEET,
    idColumn: USERS_ID_COLUMN,
    options: { cacheTtlMs: 60_000 },
  });
}

export function findByEmail(
  repository: SheetRepository<UserRow>,
  email: string,
): Promise<UserRow | undefined> {
  const normalised = email.trim().toLowerCase();
  return repository.findOne((user) => user.email.trim().toLowerCase() === normalised);
}
