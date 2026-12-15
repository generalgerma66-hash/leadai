import type { ProductRow } from "@/lib/google-sheets/products";

/** Parse the `features` / `features_json` columns into a list of strings. */
export function parseProductFeatures(product: ProductRow): string[] {
  const raw = product.features_json ?? product.features ?? "";
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item)).filter((item) => item.length > 0);
    }
  } catch {
    // Not JSON; fall through to line/comma splitting.
  }
  return raw
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/** Human-readable price summary for a product row, when data exists. */
export function formatProductPrice(product: ProductRow): string | undefined {
  if (product.price_min !== undefined || product.price_max !== undefined) {
    const min = product.price_min !== undefined ? Number(product.price_min) : undefined;
    const max = product.price_max !== undefined ? Number(product.price_max) : undefined;
    if (min !== undefined && max !== undefined) {
      return `₹${min.toLocaleString("en-IN")} – ₹${max.toLocaleString("en-IN")}`;
    }
    if (min !== undefined) return `₹${min.toLocaleString("en-IN")}`;
    if (max !== undefined) return `₹${max.toLocaleString("en-IN")}`;
  }
  if (product.price !== undefined && product.price !== "") return String(product.price);
  if (product.price_note) return product.price_note;
  return undefined;
}

/** Resolve the public URL for a product image, if a media record exists. */
export async function resolveProductImage(product: ProductRow): Promise<string | undefined> {
  if (!product.image_key) return undefined;
  try {
    const { createSheetMediaStore } = await import("@/features/media/media.repository");
    const store = createSheetMediaStore();
    const media = await store.findByKey(product.image_key);
    return media?.url || undefined;
  } catch {
    return undefined;
  }
}
