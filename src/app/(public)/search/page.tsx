import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Search } from "lucide-react";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { PageHeader } from "@/components/public/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { hearingAidBrands } from "@/config/content";
import { flattenSearchParams } from "@/features/admin/search-params";
import { loadPublishedBlogPosts } from "@/features/blog/blog.public";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";
import { listPublishedLocations } from "@/features/locations/location.service";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Search hearing aids",
  description:
    "Search hearing aid models, brands, guides, and serviceable cities across India, or request a free callback.",
  path: "/search",
  noindex: true,
});

function matchesQuery(query: string, ...fields: (string | undefined)[]): boolean {
  return fields.some((field) => field?.toLowerCase().includes(query));
}

export default async function PublicSearchPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const flat = flattenSearchParams(await props.searchParams);
  const rawQuery = (flat.q ?? "").trim();
  const query = rawQuery.toLowerCase();

  const [catalog, articles, locations] = query
    ? await Promise.all([
        tryLoadCatalog(),
        loadPublishedBlogPosts(),
        listPublishedLocations(),
      ])
    : [{ products: [], brands: [] }, [], []];

  const matchingProducts = query
    ? catalog.products.filter((product) =>
        matchesQuery(query, product.product_name, product.slug, product.short_description),
      )
    : [];

  const allBrands = new Map<string, { name: string; slug: string; summary?: string }>();
  for (const brand of hearingAidBrands) {
    allBrands.set(brand.slug, { name: brand.name, slug: brand.slug, summary: brand.summary });
  }
  for (const brand of catalog.brands) {
    if (brand.slug) {
      allBrands.set(brand.slug, {
        name: brand.brand_name,
        slug: brand.slug,
        summary: brand.description,
      });
    }
  }
  const matchingBrands = query
    ? [...allBrands.values()].filter((brand) => matchesQuery(query, brand.name, brand.summary))
    : [];

  const matchingArticles = query
    ? articles.filter((article) =>
        matchesQuery(query, article.title, article.description, article.category),
      )
    : [];

  const matchingLocations = query
    ? locations.filter((loc) =>
        matchesQuery(query, loc.city, loc.state, loc.serviceArea),
      )
    : [];

  const totalResults =
    matchingProducts.length +
    matchingBrands.length +
    matchingArticles.length +
    matchingLocations.length;

  return (
    <>
      <PageHeader
        eyebrow="Search"
        title={rawQuery ? `Results for “${rawQuery}”` : "Search hearing aids"}
        description="Find hearing aid models, brands, buying guides, and serviceable cities — or request a callback for personalized help."
        crumbs={[{ name: "Search", path: "/search" }]}
      />

      <section className="py-10 sm:py-12">
        <Container className="space-y-8">
          <form action="/search" method="get" className="flex max-w-xl gap-2">
            <label htmlFor="public-search-input" className="sr-only">
              Search hearing aids, brands, or cities
            </label>
            <Input
              id="public-search-input"
              name="q"
              type="search"
              defaultValue={rawQuery}
              placeholder="Search models, brands, prices, or city (e.g. RIC, Phonak, Pune)"
              className="h-11"
            />
            <Button type="submit" size="lg" className="bg-teal-700 text-white hover:bg-teal-800">
              <Search aria-hidden />
              Search
            </Button>
          </form>

          {query ? (
            <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
              <div className="space-y-6">
                {totalResults === 0 ? (
                  <Card>
                    <CardHeader>
                      <CardTitle>No exact matches for “{rawQuery}”</CardTitle>
                      <CardDescription>
                        Request a free callback on the right and an audiologist-guided advisor will
                        help you find options matching “{rawQuery}”.
                      </CardDescription>
                    </CardHeader>
                  </Card>
                ) : null}

                {matchingProducts.length > 0 ? (
                  <div className="space-y-3">
                    <h2 className="text-lg font-semibold">Hearing aid models ({matchingProducts.length})</h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {matchingProducts.slice(0, 8).map((product) => (
                        <Card key={product.product_id}>
                          <CardHeader className="pb-2">
                            <CardTitle className="text-base">
                              <Link href={`/products/${product.slug}`} className="hover:underline">
                                {product.product_name}
                              </Link>
                            </CardTitle>
                            {product.short_description ? (
                              <CardDescription className="line-clamp-2">
                                {product.short_description}
                              </CardDescription>
                            ) : null}
                          </CardHeader>
                          <CardContent>
                            <Link
                              href={`/products/${product.slug}`}
                              className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline"
                            >
                              View details <ArrowRight aria-hidden className="size-3.5" />
                            </Link>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                ) : null}

                {matchingBrands.length > 0 ? (
                  <div className="space-y-3">
                    <h2 className="text-lg font-semibold">Brands ({matchingBrands.length})</h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {matchingBrands.slice(0, 6).map((brand) => (
                        <Card key={brand.slug}>
                          <CardHeader className="pb-2">
                            <CardTitle className="text-base">
                              <Link href={`/brands/${brand.slug}`} className="hover:underline">
                                {brand.name}
                              </Link>
                            </CardTitle>
                            {brand.summary ? (
                              <CardDescription className="line-clamp-2">{brand.summary}</CardDescription>
                            ) : null}
                          </CardHeader>
                        </Card>
                      ))}
                    </div>
                  </div>
                ) : null}

                {matchingArticles.length > 0 ? (
                  <div className="space-y-3">
                    <h2 className="text-lg font-semibold">Guides & articles ({matchingArticles.length})</h2>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {matchingArticles.slice(0, 6).map((article) => (
                        <Card key={article.slug}>
                          <CardHeader className="pb-2">
                            <CardTitle className="text-base">
                              <Link href={`/blog/${article.slug}`} className="hover:underline">
                                {article.title}
                              </Link>
                            </CardTitle>
                            <CardDescription className="line-clamp-2">{article.description}</CardDescription>
                          </CardHeader>
                        </Card>
                      ))}
                    </div>
                  </div>
                ) : null}

                {matchingLocations.length > 0 ? (
                  <div className="space-y-3">
                    <h2 className="text-lg font-semibold">Serviceable locations ({matchingLocations.length})</h2>
                    <div className="flex flex-wrap gap-2">
                      {matchingLocations.slice(0, 12).map((loc) => (
                        <Button key={loc.id} asChild variant="outline" size="sm">
                          <Link href={`/hearing-aids-in/${loc.stateSlug}/${loc.citySlug}`}>
                            {loc.city}, {loc.state}
                          </Link>
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="rounded-2xl border bg-card p-6 shadow-sm">
                <h2 className="text-lg font-semibold">Ask about “{rawQuery}”</h2>
                <p className="mt-1 mb-4 text-sm text-muted-foreground">
                  Share your number and we will call you back with matching options and pricing.
                </p>
                <CallbackForm id="search-callback" showHeading={false} compact />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
              <span>Popular searches:</span>
              {["RIC", "Rechargeable", "Phonak", "Signia", "Prices"].map((term) => (
                <Link
                  key={term}
                  href={`/search?q=${encodeURIComponent(term)}`}
                  className="rounded-full border px-3 py-1 text-foreground hover:bg-muted"
                >
                  {term}
                </Link>
              ))}
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
