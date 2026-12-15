import Link from "next/link";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { JsonLd } from "@/components/public/json-ld";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { hearingAidBrands } from "@/config/content";
import { breadcrumbJsonLd } from "@/lib/seo/jsonld";
import { buildMetadata } from "@/lib/seo/metadata";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";

export const instant = false;

interface BrandPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: BrandPageProps) {
  const { slug } = await params;
  const catalog = await tryLoadCatalog();
  const brand = catalog.brands.find((item) => item.slug === slug);
  const fallbackBrand = hearingAidBrands.find((item) => item.slug === slug);
  if (!brand && !fallbackBrand) {
    return { title: "Brand not found" };
  }
  return buildMetadata({
    title: brand?.brand_name ?? fallbackBrand?.name ?? "Brand",
    description: brand?.description || fallbackBrand?.summary || "Hearing-aid brand overview.",
    path: `/brands/${slug}`,
  });
}

export default async function BrandDetailPage({ params }: BrandPageProps) {
  const { slug } = await params;
  const catalog = await tryLoadCatalog();
  const catalogBrand = catalog.brands.find((item) => item.slug === slug);
  const fallbackBrand = hearingAidBrands.find((item) => item.slug === slug);
  const brand = catalogBrand ?? (fallbackBrand
    ? {
        brand_id: "",
        brand_name: fallbackBrand.name,
        slug: fallbackBrand.slug,
        description: fallbackBrand.summary,
        website_url: undefined,
      }
    : undefined);

  if (!brand) {
    return (
      <Container className="py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Brand not found</h1>
        <p className="mt-4 text-muted-foreground">
          The brand &ldquo;{slug}&rdquo; does not exist in the catalogue.
        </p>
        <Link href="/brands" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
          Back to brands
        </Link>
      </Container>
    );
  }

  const related = catalog.products.filter((item) => item.brand_id === brand.brand_id).slice(0, 6);
  const crumbs = [
    { name: "Hearing aids", path: "/hearing-aids" },
    { name: "Brands", path: "/brands" },
    { name: brand.brand_name, path: `/brands/${slug}` },
  ];

  return (
    <>
      <PageHeader
        eyebrow="Hearing aid brand"
        title={brand.brand_name}
        description={brand.description}
        crumbs={crumbs}
      />

      <Container className="py-12 lg:py-16">
        <SectionHeading
          eyebrow="Brand overview"
          title={brand.brand_name}
          description={brand.description || "No public description is available for this brand."}
        />

        <div className="mt-8 grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-6 rounded-2xl border bg-card p-6">
            <h2 className="font-semibold">About this brand</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {brand.description || "No public description is available for this brand."}
            </p>
            {brand.website_url ? (
              <p className="text-sm">
                <a
                  href={brand.website_url}
                  className="font-medium text-teal-700 underline underline-offset-2"
                  rel="noreferrer"
                >
                  Visit the brand website
                </a>
              </p>
            ) : null}
            <div className="space-y-4 rounded-2xl border bg-muted/30 p-5">
              <h2 className="font-semibold">Enquire</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Request a callback to discuss products from this brand.
              </p>
              <CallbackForm id={`brand-${slug}-callback`} compact />
            </div>
          </div>

          <div>
            <SectionHeading eyebrow="Products" title="Products linked to this brand" />
            {related.length > 0 ? (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {related.map((product) => (
                  <Link
                    key={product.product_id}
                    href={`/products/${product.slug}`}
                    className="rounded-2xl border bg-card p-5 transition-colors hover:border-teal-300"
                  >
                    <h3 className="font-semibold">{product.product_name}</h3>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      {product.short_description || product.description || ""}
                    </p>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-6 text-sm text-muted-foreground">
                No products are currently linked to this brand in the catalogue.
              </p>
            )}
          </div>
        </div>
      </Container>

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Brand",
          name: brand.brand_name,
          url: `/brands/${slug}`,
        }}
      />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </>
  );
}
