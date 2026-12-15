import type { BrandRow } from "@/lib/google-sheets/brands";
import type { CategoryRow } from "@/lib/google-sheets/categories";
import type { ProductRow } from "@/lib/google-sheets/products";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { PRODUCT_STATUSES } from "@/features/products/product.schema";
import { humanize } from "@/lib/format";

export function ProductForm({
  action,
  product,
  brands,
  categories,
  submitLabel,
  pendingLabel,
}: {
  action: (formData: FormData) => void | Promise<void>;
  product?: ProductRow;
  brands: BrandRow[];
  categories: CategoryRow[];
  submitLabel: string;
  pendingLabel?: string;
}) {
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {product ? <input type="hidden" name="productId" value={product.product_id} /> : null}

      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="product-name">Product name</Label>
        <Input
          id="product-name"
          name="product_name"
          required
          minLength={2}
          maxLength={200}
          defaultValue={product?.product_name ?? ""}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-slug">Slug</Label>
        <Input
          id="product-slug"
          name="slug"
          maxLength={200}
          defaultValue={product?.slug ?? ""}
          placeholder="auto-generated from name"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-model">Model</Label>
        <Input id="product-model" name="model" maxLength={120} defaultValue={product?.model ?? ""} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-brand">Brand</Label>
        <Select id="product-brand" name="brand_id" defaultValue={product?.brand_id ?? ""}>
          <option value="">No brand</option>
          {brands.map((brand) => (
            <option key={brand.brand_id} value={brand.brand_id}>
              {brand.brand_name}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-category">Category</Label>
        <Select id="product-category" name="category_id" defaultValue={product?.category_id ?? ""}>
          <option value="">No category</option>
          {categories.map((category) => (
            <option key={category.category_id} value={category.category_id}>
              {category.category_name}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-price-min">Price from (INR)</Label>
        <Input
          id="product-price-min"
          name="price_min"
          inputMode="numeric"
          pattern="\d*"
          defaultValue={product?.price_min?.toString() ?? ""}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-price-max">Price to (INR)</Label>
        <Input
          id="product-price-max"
          name="price_max"
          inputMode="numeric"
          pattern="\d*"
          defaultValue={product?.price_max?.toString() ?? ""}
        />
      </div>

      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="product-price-note">Price note</Label>
        <Input
          id="product-price-note"
          name="price_note"
          maxLength={300}
          defaultValue={product?.price_note ?? ""}
          placeholder="e.g. Price includes fitting and first-year service"
        />
      </div>

      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="product-short">Short description</Label>
        <Textarea
          id="product-short"
          name="short_description"
          maxLength={400}
          className="min-h-16"
          defaultValue={product?.short_description ?? ""}
        />
      </div>

      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="product-description">Description (Markdown)</Label>
        <Textarea
          id="product-description"
          name="description_markdown"
          maxLength={8000}
          className="min-h-40 font-mono text-xs"
          defaultValue={product?.description_markdown ?? product?.description ?? ""}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-image">Image key</Label>
        <Input id="product-image" name="image_key" maxLength={300} defaultValue={product?.image_key ?? ""} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="product-status">Status</Label>
        <Select id="product-status" name="status" defaultValue={product?.status ?? "draft"}>
          {PRODUCT_STATUSES.filter((status) => status !== "archived").map((status) => (
            <option key={status} value={status}>
              {humanize(status)}
            </option>
          ))}
        </Select>
      </div>

      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="is_featured"
          defaultChecked={product?.is_featured === "TRUE"}
          className="size-4 rounded border-input"
        />
        Feature this product on the website
      </label>

      <div className="sm:col-span-2">
        <SubmitButton size="sm" pendingLabel={pendingLabel ?? "Saving..."}>
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
