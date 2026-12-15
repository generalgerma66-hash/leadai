import { describe, expect, it } from "vitest";

import { createCatalogService } from "@/features/catalog/catalog.service";
import {
  formatProductPrice,
  parseProductFeatures,
} from "@/features/catalog/product.utils";
import { createBrandsRepository, findBrandBySlug } from "@/lib/google-sheets/brands";
import { createCategoriesRepository, findCategoryBySlug } from "@/lib/google-sheets/categories";
import {
  createLocationsRepository,
  findLocationByStateAndCity,
} from "@/lib/google-sheets/locations";
import { createPagesRepository, findPageByPath } from "@/lib/google-sheets/pages";
import {
  createProductsRepository,
  findProductBySlug,
  type ProductRow,
} from "@/lib/google-sheets/products";
import type { SheetsApi } from "@/lib/sheets/client";
import { getWorksheetHeaders, type WorksheetName } from "@/lib/sheets/schema";
import { recordToRow } from "@/lib/sheets/values";
import { slugify } from "@/lib/utils/slug";

class FakeSheets implements SheetsApi {
  readonly sheets = new Map<string, string[][]>();

  constructor(seed: Record<string, string[][]>) {
    for (const [name, rows] of Object.entries(seed)) {
      this.sheets.set(name, rows.map((row) => [...row]));
    }
  }

  async getValues(range: string): Promise<string[][]> {
    return (this.sheets.get(range) ?? []).map((row) => [...row]);
  }

  async batchGet(ranges: string[]): Promise<string[][][]> {
    return ranges.map((range) => (this.sheets.get(range) ?? []).map((row) => [...row]));
  }

  async append(range: string, values: string[][]): Promise<void> {
    const rows = this.sheets.get(range) ?? [];
    rows.push(...values.map((row) => [...row]));
    this.sheets.set(range, rows);
  }

  async update(range: string, values: string[][]): Promise<void> {
    const match = /^'([^']+)'!A(\d+):/.exec(range);
    if (!match) throw new Error(`Unexpected range: ${range}`);
    const [, name, rowNumber] = match;
    const rows = this.sheets.get(name);
    if (!rows) throw new Error(`Missing worksheet: ${name}`);
    rows[Number(rowNumber) - 1] = [...values[0]];
  }

  async batchUpdate(data: { range: string; values: string[][] }[]): Promise<void> {
    for (const entry of data) await this.update(entry.range, entry.values);
  }

  async clear(range: string): Promise<void> {
    const rows = this.sheets.get(range);
    if (rows) this.sheets.set(range, [rows[0] ?? []]);
  }

  async getSheetTitles(): Promise<string[]> {
    return [...this.sheets.keys()];
  }

  async addSheet(title: string): Promise<void> {
    if (!this.sheets.has(title)) this.sheets.set(title, []);
  }
}

const NOW = "2026-12-12T00:00:00.000Z";

function sheet<T extends object>(name: WorksheetName, records: T[]): string[][] {
  const headers = getWorksheetHeaders(name);
  return [
    [...headers],
    ...records.map((record) => recordToRow(headers, record as Record<string, unknown>)),
  ];
}

function product(overrides: Partial<ProductRow> = {}): ProductRow {
  return {
    product_id: "PRD_1",
    product_name: "Alpha RIC",
    slug: "alpha-ric",
    brand_id: "BRD_1",
    category_id: "CAT_1",
    model: "Alpha 10",
    status: "active",
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

function catalogApi(): SheetsApi {
  return new FakeSheets({
    Products: sheet("Products", [
      product({
        price_min: 25000,
        price_max: 65000,
        features_json: '["Rechargeable", 42, ""]',
      }),
      product({
        product_id: "PRD_2",
        product_name: "Old BTE",
        slug: "old-bte",
        status: "deleted",
      }),
      product({
        product_id: "PRD_3",
        product_name: "Archived ITE",
        slug: "archived-ite",
        archived_at: NOW,
      }),
    ]),
    Brands: sheet("Brands", [
      {
        brand_id: "BRD_1",
        brand_name: "Alpha",
        slug: "alpha",
        status: "active",
        created_at: NOW,
        updated_at: NOW,
      },
      {
        brand_id: "BRD_2",
        brand_name: "Retired",
        slug: "retired",
        status: "deleted",
        created_at: NOW,
        updated_at: NOW,
      },
    ]),
    Categories: sheet("Categories", [
      {
        category_id: "CAT_1",
        category_name: "Receiver in canal",
        slug: "ric",
        status: "active",
        created_at: NOW,
        updated_at: NOW,
      },
    ]),
    Locations: sheet("Locations", [
      {
        location_id: "LOC_1",
        state: "West Bengal",
        state_slug: "west-bengal",
        city: "Kolkata",
        city_slug: "kolkata",
        slug: "kolkata",
        service_available: "Call-first service",
        page_title: "Hearing aids in Kolkata",
        status: "active",
        is_physical_clinic: "FALSE",
        created_at: NOW,
        updated_at: NOW,
      },
      {
        location_id: "LOC_2",
        state_slug: "west-bengal",
        city_slug: "siliguri",
        status: "deleted",
        created_at: NOW,
        updated_at: NOW,
      },
    ]),
    Pages: sheet("Pages", [
      {
        id: "PAGE_1",
        path: "/hearing-aid-guide",
        title: "Hearing aid guide",
        status: "active",
        created_at: NOW,
        updated_at: NOW,
      },
      {
        id: "PAGE_2",
        path: "/old-guide",
        status: "active",
        archived_at: NOW,
        created_at: NOW,
        updated_at: NOW,
      },
    ]),
  });
}

describe("slugify", () => {
  it("normalises display names into URL slugs", () => {
    expect(slugify("West Bengal")).toBe("west-bengal");
    expect(slugify("  Jammu & Kashmir  ")).toBe("jammu-kashmir");
    expect(slugify("New Delhi (NCT)")).toBe("new-delhi-nct");
    expect(slugify("!!!")).toBe("item");
  });
});

describe("product display helpers", () => {
  it("parses JSON feature lists and falls back to text splitting", () => {
    expect(parseProductFeatures(product({ features_json: '["Rechargeable", 42, ""]' }))).toEqual([
      "Rechargeable",
      "42",
    ]);
    expect(parseProductFeatures(product({ features: "Bluetooth\nTelecoil, App control" }))).toEqual([
      "Bluetooth",
      "Telecoil",
      "App control",
    ]);
    expect(parseProductFeatures(product({ features: "" }))).toEqual([]);
  });

  it("formats ranges, single prices and notes without inventing a price", () => {
    expect(formatProductPrice(product({ price_min: 25000, price_max: 65000 }))).toBe(
      "₹25,000 – ₹65,000",
    );
    expect(formatProductPrice(product({ price_min: "18000" }))).toBe("₹18,000");
    expect(formatProductPrice(product({ price: 45990 }))).toBe("45990");
    expect(formatProductPrice(product({ price_note: "Price on request" }))).toBe("Price on request");
    expect(formatProductPrice(product())).toBeUndefined();
  });
});

describe("catalog repositories", () => {
  it("finds active rows through the typed repository helpers", async () => {
    const api = catalogApi();

    await expect(createProductsRepository(api).findById("PRD_1")).resolves.toMatchObject({
      product_id: "PRD_1",
      slug: "alpha-ric",
    });
    await expect(findProductBySlug(createProductsRepository(api), "alpha-ric")).resolves.toMatchObject({
      product_id: "PRD_1",
    });
    await expect(findBrandBySlug(createBrandsRepository(api), "alpha")).resolves.toMatchObject({
      brand_id: "BRD_1",
    });
    await expect(findCategoryBySlug(createCategoriesRepository(api), "ric")).resolves.toMatchObject({
      category_id: "CAT_1",
    });
    await expect(
      findLocationByStateAndCity(createLocationsRepository(api), "west-bengal", "kolkata"),
    ).resolves.toMatchObject({ location_id: "LOC_1" });
    await expect(findPageByPath(createPagesRepository(api), "/hearing-aid-guide")).resolves.toMatchObject({
      id: "PAGE_1",
    });
  });
});

describe("catalog service", () => {
  it("filters deleted and archived rows and resolves slugs", async () => {
    const service = createCatalogService({ api: catalogApi() });

    await expect(service.listProducts()).resolves.toMatchObject([{ product_id: "PRD_1" }]);
    await expect(service.findProductBySlug("alpha-ric")).resolves.toMatchObject({
      product_id: "PRD_1",
    });
    await expect(service.findProductBySlug("old-bte")).resolves.toBeUndefined();
    await expect(service.findProductBySlug("archived-ite")).resolves.toBeUndefined();

    await expect(service.listBrands()).resolves.toMatchObject([{ brand_id: "BRD_1" }]);
    await expect(service.findBrandBySlug("alpha")).resolves.toMatchObject({
      brand_name: "Alpha",
    });
    await expect(service.findBrandBySlug("retired")).resolves.toBeUndefined();

    await expect(service.listCategories()).resolves.toMatchObject([{ category_id: "CAT_1" }]);
    await expect(service.listLocations()).resolves.toMatchObject([{ location_id: "LOC_1" }]);
    await expect(service.findLocationByStateAndCity("west-bengal", "kolkata")).resolves.toMatchObject({
      city: "Kolkata",
    });
    await expect(service.findLocationByStateAndCity("west-bengal", "siliguri")).resolves.toBeUndefined();

    await expect(service.listPages()).resolves.toMatchObject([{ id: "PAGE_1" }]);
    await expect(service.findPageByPath("/hearing-aid-guide")).resolves.toMatchObject({
      title: "Hearing aid guide",
    });
    await expect(service.findPageByPath("/old-guide")).resolves.toBeUndefined();
  });
});
