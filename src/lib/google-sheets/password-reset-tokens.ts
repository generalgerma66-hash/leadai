import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `PasswordResetTokens` worksheet repository. Only token hashes are stored. */

export interface PasswordResetTokenRow {
  reset_id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  used_at?: string;
  requested_by?: string;
  created_at: string;
  ip_hash?: string;
}

export const PASSWORD_RESET_TOKENS_SHEET = "PasswordResetTokens" as const;
export const PASSWORD_RESET_TOKENS_ID_COLUMN = "reset_id" as const;

export function createPasswordResetTokensRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<PasswordResetTokenRow> {
  return createRepository<PasswordResetTokenRow>(api, {
    worksheet: PASSWORD_RESET_TOKENS_SHEET,
    idColumn: PASSWORD_RESET_TOKENS_ID_COLUMN,
    options: { enableCache: false },
  });
}
