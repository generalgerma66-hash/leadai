import "server-only";

import { assertPermission, type Principal } from "@/lib/auth/guards";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import {
  createProductsRepository,
  type ProductRow,
} from "@/lib/google-sheets/products";
import { createBrandsRepository, type BrandRow } from "@/lib/google-sheets/brands";
import {
  createCategoriesRepository,
  type CategoryRow,
} from "@/lib/google-sheets/categories";
import { createId } from "@/lib/utils/id";
import { slugify } from "@/lib/utils/slug";

import type { ProductCreateInput, ProductUpdateInput } from "./product.schema";

/** Product catalogue administration (create, edit, deactivate, delete). */

export interface ProductServiceDeps {
  products?: SheetRepository<ProductRow>;
  brands?: SheetRepository<BrandRow>;
  categories?: SheetRepository<CategoryRow>;
  now?: () => number;
}

export interface ProductListFilters {
  q?: string;
  status?: string;
  brandId?: string;
}

function resolve(deps: ProductServiceDeps) {
  return {
    products: deps.products ?? createProductsRepository(),
    brands: deps.brands ?? createBrandsRepository(),
    categories: deps.categories ?? createCategoriesRepository(),
  };
}

function ensurePriceOrder(min?: string, max?: string): void {
  if (min !== undefined && max !== undefined && Number(min) > Number(max)) {
    throw new ValidationError("Minimum price cannot be greater than maximum price");
  }
}

export async function listProductsForAdmin(
  principal: Principal,
  filters: ProductListFilters = {},
  deps: ProductServiceDeps = {},
): Promise<ProductRow[]> {
  assertPermission(principal, "products:read");
  const { products } = resolve(deps);
  const query = filters.q?.trim().toLowerCase();

  return (await products.list())
    .filter((product) => (filters.status ? product.status === filters.status : true))
    .filter((product) => (filters.brandId ? product.brand_id === filters.brandId : true))
    .filter((product) => (query ? product.product_name.toLowerCase().includes(query) : true))
    .sort((a, b) => a.product_name.localeCompare(b.product_name));
}

export async function listBrandOptions(
  principal: Principal,
  deps: ProductServiceDeps = {},
): Promise<BrandRow[]> {
  assertPermission(principal, "products:read");
  return (await resolve(deps).brands.list()).sort((a, b) =>
    a.brand_name.localeCompare(b.brand_name),
  );
}

export async function listCategoryOptions(
  principal: Principal,
  deps: ProductServiceDeps = {},
): Promise<CategoryRow[]> {
  assertPermission(principal, "products:read");
  return (await resolve(deps).categories.list()).sort((a, b) =>
    a.category_name.localeCompare(b.category_name),
  );
}

export async function getProductForAdmin(
  principal: Principal,
  productId: string,
  deps: ProductServiceDeps = {},
): Promise<ProductRow> {
  assertPermission(principal, "products:read");
  const product = await resolve(deps).products.findById(productId);
  if (!product || product.archived_at) throw new NotFoundError("Product not found");
  return product;
}

export async function createProduct(
  principal: Principal,
  input: ProductCreateInput,
  deps: ProductServiceDeps = {},
): Promise<ProductRow> {
  assertPermission(principal, "products:write");
  const { products, brands, categories } = resolve(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  ensurePriceOrder(input.price_min, input.price_max);

  const slug = slugify(input.slug ?? input.product_name);
  const duplicate = await products.findOne(
    (product) => product.slug === slug && !product.archived_at,
  );
  if (duplicate) throw new ConflictError("A product with that slug already exists");

  if (input.brand_id) {
    const brand = await brands.findById(input.brand_id);
    if (!brand) throw new ValidationError("Select a valid brand");
  }
  if (input.category_id) {
    const category = await categories.findById(input.category_id);
    if (!category) throw new ValidationError("Select a valid category");
  }

  const row: ProductRow = {
    product_id: createId("PROD"),
    product_name: input.product_name,
    slug,
    brand_id: input.brand_id,
    category_id: input.category_id,
    model: input.model,
    short_description: input.short_description,
    description_markdown: input.description_markdown,
    price_min: input.price_min,
    price_max: input.price_max,
    price_note: input.price_note,
    image_key: input.image_key,
    status: input.status,
    is_featured: input.is_featured ? "TRUE" : "FALSE",
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };

  return products.create(row);
}

export async function updateProduct(
  principal: Principal,
  productId: string,
  input: ProductUpdateInput,
  deps: ProductServiceDeps = {},
): Promise<ProductRow> {
  assertPermission(principal, "products:write");
  const { products } = resolve(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const product = await products.findById(productId);
  if (!product || product.archived_at) throw new NotFoundError("Product not found");

  if (input.price_min !== undefined || input.price_max !== undefined) {
    ensurePriceOrder(
      input.price_min ?? product.price_min?.toString(),
      input.price_max ?? product.price_max?.toString(),
    );
  }

  const patch: Partial<ProductRow> = {
    updated_at: nowIso,
    updated_by: principal.id,
  };
  for (const key of [
    "product_name",
    "model",
    "brand_id",
    "category_id",
    "short_description",
    "description_markdown",
    "price_min",
    "price_max",
    "price_note",
    "image_key",
    "status",
  ] as const) {
    const value = input[key];
    if (value !== undefined) {
      (patch as Record<string, unknown>)[key] = value;
    }
  }
  if (input.slug !== undefined) {
    const slug = slugify(input.slug);
    const duplicate = await products.findOne(
      (item) => item.slug === slug && item.product_id !== productId && !item.archived_at,
    );
    if (duplicate) throw new ConflictError("A product with that slug already exists");
    patch.slug = slug;
  }
  if (input.is_featured !== undefined) {
    patch.is_featured = input.is_featured ? "TRUE" : "FALSE";
  }

  return products.update(product.product_id, patch);
}

export async function setProductStatus(
  principal: Principal,
  productId: string,
  status: "draft" | "published" | "inactive",
  deps: ProductServiceDeps = {},
): Promise<ProductRow> {
  assertPermission(principal, "products:write");
  const { products } = resolve(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const product = await products.findById(productId);
  if (!product || product.archived_at) throw new NotFoundError("Product not found");
  return products.update(product.product_id, {
    status,
    updated_at: nowIso,
    updated_by: principal.id,
  });
}

export async function archiveProduct(
  principal: Principal,
  productId: string,
  deps: ProductServiceDeps = {},
): Promise<ProductRow> {
  assertPermission(principal, "products:write");
  const { products } = resolve(deps);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const product = await products.findById(productId);
  if (!product) throw new NotFoundError("Product not found");
  return products.update(product.product_id, {
    status: "archived",
    archived_at: nowIso,
    updated_at: nowIso,
    updated_by: principal.id,
  });
}
