import { tryGetPublicEnv, tryGetServerEnv } from "@/config/env";

/**
 * Small request helpers for the public lead endpoint. Pure so they are testable.
 */

export function isAllowedOrigin(origin: string | null, requestUrl: string): boolean {
  if (!origin) return true;

  const allowed = new Set<string>();
  const publicEnv = tryGetPublicEnv();
  const serverEnv = tryGetServerEnv();
  if (publicEnv?.NEXT_PUBLIC_APP_URL) allowed.add(publicEnv.NEXT_PUBLIC_APP_URL);
  if (serverEnv?.APP_URL) allowed.add(serverEnv.APP_URL);
  if (allowed.has(origin)) return true;

  try {
    return new URL(origin).host === new URL(requestUrl).host;
  } catch {
    return false;
  }
}

export function getClientIp(headers: Headers): string | undefined {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip") ?? undefined;
}

export function splitRecipients(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[,;]/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}
