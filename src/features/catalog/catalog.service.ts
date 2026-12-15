import "server-only";

import { getSheetsClient, type SheetsApi } from "@/lib/google-sheets/client";
import { createCategoriesRepository } from "@/lib/google-sheets/categories";
import { createBrandsRepository } from "@/lib/google-sheets/brands";
import { createLocationsRepository } from "@/lib/google-sheets/locations";
import { createPagesRepository } from "@/lib/google-sheets/pages";
import { createProductsRepository, type ProductRow } from "@/lib/google-sheets/products";
import type { BrandRow } from "@/lib/google-sheets/brands";
import type { CategoryRow } from "@/lib/google-sheets/categories";
import type { LocationRow } from "@/lib/google-sheets/locations";
import type { PageRow } from "@/lib/google-sheets/pages";

export interface CatalogServiceDeps {
  api?: SheetsApi;
}

export interface CatalogService {
  listProducts(): Promise<ProductRow[]>;
  findProductBySlug(slug: string): Promise<ProductRow | undefined>;
  listBrands(): Promise<BrandRow[]>;
  findBrandBySlug(slug: string): Promise<BrandRow | undefined>;
  listCategories(): Promise<CategoryRow[]>;
  findLocationByStateAndCity(state: string, city: string): Promise<LocationRow | undefined>;
  listLocations(): Promise<LocationRow[]>;
  findPageByPath(path: string): Promise<PageRow | undefined>;
  listPages(): Promise<PageRow[]>;
}

export interface CatalogData {
  products: ProductRow[];
  brands: BrandRow[];
  categories: CategoryRow[];
  locations: LocationRow[];
  pages: PageRow[];
}

const PUBLIC_STATUSES = new Set(["published", "active"]);

function isPublicRow<T extends { status?: string; archived_at?: string }>(row: T): boolean {
  return !row.archived_at && PUBLIC_STATUSES.has((row.status ?? "").trim().toLowerCase());
}

function isActiveRow<T extends { status?: string; archived_at?: string }>(row: T): boolean {
  return isPublicRow(row);
}

export function createCatalogService(deps: CatalogServiceDeps = {}): CatalogService {
  const api = deps.api ?? getSheetsClient();
  const productsRepository = createProductsRepository(api);
  const brandsRepository = createBrandsRepository(api);
  const categoriesRepository = createCategoriesRepository(api);
  const locationsRepository = createLocationsRepository(api);
  const pagesRepository = createPagesRepository(api);

  return {
    listProducts: async () => (await productsRepository.list()).filter(isActiveRow),
    findProductBySlug: async (slug) => {
      const product = await productsRepository.findOne((row) => row.slug === slug);
      return product && isActiveRow(product) ? product : undefined;
    },
    listBrands: async () => (await brandsRepository.list()).filter(isActiveRow),
    findBrandBySlug: async (slug) => {
      const brand = await brandsRepository.findOne((row) => row.slug === slug);
      return brand && isActiveRow(brand) ? brand : undefined;
    },
    listCategories: async () => (await categoriesRepository.list()).filter(isActiveRow),
    findLocationByStateAndCity: async (state, city) => {
      const location = await locationsRepository.findOne(
        (row) => row.state_slug === state && row.city_slug === city,
      );
      return location && isActiveRow(location) ? location : undefined;
    },
    listLocations: async () => (await locationsRepository.list()).filter(isActiveRow),
    findPageByPath: async (path) => {
      const page = await pagesRepository.findOne((row) => row.path === path);
      return page && isActiveRow(page) ? page : undefined;
    },
    listPages: async () => (await pagesRepository.list()).filter(isActiveRow),
  };
}

/** Default service using the shared Sheets client. */
export function loadCatalogService(): CatalogService {
  return createCatalogService();
}

/**
 * Loads the whole public catalog, degrading to empty data when the Sheets
 * backend is not configured (e.g. during a build without environment). Only
 * published/active rows are exposed publicly; drafts and inactive rows are
 * never leaked to public pages. Pages render a static fallback in that case.
 */
export async function tryLoadCatalog(): Promise<CatalogData> {
  "use cache";
  try {
    const service = createCatalogService();
    const [products, brands, categories, locations, pages] = await Promise.all([
      service.listProducts(),
      service.listBrands(),
      service.listCategories(),
      service.listLocations(),
      service.listPages(),
    ]);
    return { products, brands, categories, locations, pages };
  } catch {
    return { products: [], brands: [], categories: [], locations: [], pages: [] };
  }
}
