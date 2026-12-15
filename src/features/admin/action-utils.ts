/** Helpers shared by admin Server Actions. */

export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function formOptional(formData: FormData, key: string): string | undefined {
  const value = formString(formData, key).trim();
  return value.length > 0 ? value : undefined;
}

export function formBoolean(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

/** Only allow redirects within the admin application. */
export function safeRedirectTo(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  if (!value.startsWith("/admin") || value.startsWith("//")) return fallback;
  return value;
}

export function withMessage(
  path: string,
  key: "notice" | "error",
  message: string,
): string {
  const url = new URL(path, "https://admin.invalid");
  url.searchParams.delete(key === "notice" ? "error" : "notice");
  url.searchParams.set(key, message);
  return `${url.pathname}${url.search}`;
}
