import type { MetadataRoute } from "next";

import { hearingAidBrands } from "@/config/content";
import { loadPublishedBlogPosts } from "@/features/blog/blog.public";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";
import { listPublishedLocations } from "@/features/locations/location.service";
import { getSiteUrl } from "@/lib/seo/metadata";

const staticPaths = [
  "/",
  "/hearing-aids",
  "/hearing-aid-categories",
  "/brands",
  "/hearing-aid-prices",
  "/hearing-aid-guide",
  "/products",
  "/book-callback",
  "/blog",
  "/about-us",
  "/contact",
  "/privacy-policy",
  "/terms-and-conditions",
  "/disclaimer",
] as const;

const LAST_REVIEWED = new Date("2026-12-12T00:00:00.000Z");

/**
 * Sitemap lists indexable URLs only. Drafts, noindexed posts, unpublished
 * locations and admin routes are excluded. Content is read from the CMS where
 * available and falls back to bundled seed articles when Sheets is offline.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const catalog = await tryLoadCatalog();
  const [articles, locations] = await Promise.all([
    loadPublishedBlogPosts(),
    listPublishedLocations(),
  ]);

  const pages: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: `${base}${path === "/" ? "/" : path}`,
    lastModified: LAST_REVIEWED,
    changeFrequency: path === "/" || path === "/blog" ? "weekly" : "monthly",
    priority: path === "/" ? 1 : path === "/book-callback" ? 0.9 : 0.7,
  }));

  const blogEntries: MetadataRoute.Sitemap = articles
    .filter((article) => !article.noindex)
    .map((article) => ({
      url: `${base}/blog/${article.slug}`,
      lastModified: new Date(`${article.updated}T00:00:00Z`),
      changeFrequency: "monthly",
      priority: 0.6,
    }));

  const dynamicEntries = new Map<string, MetadataRoute.Sitemap[number]>();
  const addEntry = (path: string, priority: number) => {
    dynamicEntries.set(path, {
      url: `${base}${path}`,
      lastModified: LAST_REVIEWED,
      changeFrequency: "monthly",
      priority,
    });
  };

  for (const product of catalog.products) {
    if (product.slug) addEntry(`/products/${product.slug}`, 0.8);
  }

  const brandSlugs = new Set<string>([
    ...catalog.brands.map((brand) => brand.slug).filter((slug): slug is string => Boolean(slug)),
    ...hearingAidBrands.map((brand) => brand.slug),
  ]);
  for (const slug of brandSlugs) addEntry(`/brands/${slug}`, 0.7);

  for (const location of locations) {
    if (location.stateSlug && location.citySlug) {
      addEntry(`/hearing-aids-in/${location.stateSlug}/${location.citySlug}`, 0.6);
    }
  }

  return [...pages, ...blogEntries, ...dynamicEntries.values()];
}
