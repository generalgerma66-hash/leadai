/** Normalises Next.js searchParams (string | string[] | undefined) to a flat record. */
export function flattenSearchParams(
  searchParams: Record<string, string | string[] | undefined> | undefined,
): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(searchParams ?? {})) {
    const single = Array.isArray(value) ? value[0] : value;
    if (single !== undefined && single !== "") flat[key] = single;
  }
  return flat;
}
