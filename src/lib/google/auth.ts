import "server-only";

import { JWT } from "google-auth-library";

import { getServerEnv } from "@/config/env";
import { ConfigurationError, UpstreamError } from "@/lib/errors";

/**
 * Shared Google service-account auth.
 *
 * A single JWT client is reused per scope set so access tokens are cached by
 * the library rather than minted on every call.
 */

export const GOOGLE_SCOPES = {
  sheets: ["https://www.googleapis.com/auth/spreadsheets"],
  analytics: ["https://www.googleapis.com/auth/analytics.readonly"],
} as const;

const clients = new Map<string, JWT>();

export function getGoogleJwt(scopes: readonly string[]): JWT {
  const cacheKey = [...scopes].sort().join(" ");
  const existing = clients.get(cacheKey);
  if (existing) return existing;

  const env = getServerEnv();
  if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !env.GOOGLE_PRIVATE_KEY) {
    throw new ConfigurationError("Google service account credentials are missing");
  }

  const client = new JWT({
    email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    key: env.GOOGLE_PRIVATE_KEY,
    scopes: [...scopes],
  });

  clients.set(cacheKey, client);
  return client;
}

export async function getGoogleAccessToken(scopes: readonly string[]): Promise<string> {
  try {
    const token = await getGoogleJwt(scopes).getAccessToken();
    if (!token?.token) {
      throw new UpstreamError("Google did not return an access token");
    }
    return token.token;
  } catch (error) {
    if (error instanceof ConfigurationError || error instanceof UpstreamError) {
      throw error;
    }
    throw new UpstreamError("Failed to obtain a Google access token", {
      cause: error instanceof Error ? error.message : String(error),
    });
  }
}

export function getSheetsAccessToken(): Promise<string> {
  return getGoogleAccessToken(GOOGLE_SCOPES.sheets);
}
