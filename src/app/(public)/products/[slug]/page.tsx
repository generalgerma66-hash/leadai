import Image from "next/image";
import Link from "next/link";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { JsonLd } from "@/components/public/json-ld";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { breadcrumbJsonLd } from "@/lib/seo/jsonld";
import { buildMetadata } from "@/lib/seo/metadata";
import { productJsonLd } from "@/lib/seo/product-jsonld";
import { parseProductFeatures, formatProductPrice, resolveProductImage } from "@/features/catalog/product.utils";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";
import type { BrandRow } from "@/lib/google-sheets/brands";
import type { CategoryRow } from "@/lib/google-sheets/categories";

export const instant = false;

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps) {
  const { slug } = await params;
  const catalog = await tryLoadCatalog();
  const product = catalog.products.find((item) => item.slug === slug);
  if (!product) {
    return { title: "Product not found" };
  }
  return buildMetadata({
    title: product.product_name,
    description:
      product.short_description || product.description || "Hearing-aid product details and price guidance.",
    path: `/products/${slug}`,
  });
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const catalog = await tryLoadCatalog();
  const product = catalog.products.find((item) => item.slug === slug);

  if (!product) {
    return (
      <Container className="py-16">
        <h1 className="text-3xl font-semibold tracking-tight">Product not found</h1>
        <p className="mt-4 text-muted-foreground">
          The product &ldquo;{slug}&rdquo; does not exist in the catalogue.
        </p>
        <Link href="/products" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
          Back to products
        </Link>
      </Container>
    );
  }

  const brand: BrandRow | undefined = product.brand_id
    ? catalog.brands.find((item) => item.brand_id === product.brand_id)
    : undefined;
  const category: CategoryRow | undefined = product.category_id
    ? catalog.categories.find((item) => item.category_id === product.category_id)
    : undefined;
  const imageUrl = await resolveProductImage(product);
  const features = parseProductFeatures(product);
  const price = formatProductPrice(product);
  const description = product.short_description || product.description || "";
  const related = catalog.products
    .filter(
      (item) =>
        item.product_id !== product.product_id &&
        (item.category_id === product.category_id || (product.brand_id !== undefined && item.brand_id === product.brand_id)),
    )
    .slice(0, 4);

  const crumbs = [
    { name: "Hearing aids", path: "/hearing-aids" },
    { name: "Products", path: "/products" },
    { name: product.product_name, path: `/products/${slug}` },
  ];

  const jsonLd = productJsonLd({
    name: product.product_name,
    description: description || undefined,
    url: `/products/${slug}`,
    image: imageUrl,
    brandName: brand?.brand_name,
    price,
    priceCurrency: price?.startsWith("₹") ? "INR" : undefined,
    availability: product.status === "active" ? "https://schema.org/InStock" : undefined,
  });

  return (
    <>
      <PageHeader
        eyebrow="Hearing aid product"
        title={product.product_name}
        description={description}
        crumbs={crumbs}
      >
        <div className="mt-6 flex flex-wrap gap-2 text-xs">
          {brand ? (
            <span className="rounded-full border bg-muted/40 px-3 py-1 text-muted-foreground">
              Brand: {brand.brand_name}
            </span>
          ) : null}
          {category ? (
            <span className="rounded-full border bg-muted/40 px-3 py-1 text-muted-foreground">
              Category: {category.category_name}
            </span>
          ) : null}
          {product.model ? (
            <span className="rounded-full border bg-muted/40 px-3 py-1 text-muted-foreground">
              Model: {product.model}
            </span>
          ) : null}
        </div>
      </PageHeader>

      <Container className="py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-8">
            {imageUrl ? (
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border bg-muted/40">
                <Image
                  src={imageUrl}
                  alt={`${product.product_name} hearing aid`}
                  fill
                  sizes="(min-width: 1024px) 55vw, 100vw"
                  className="object-contain"
                  priority
                />
              </div>
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-2xl border bg-muted/40 text-sm text-muted-foreground">
                Product image not available
              </div>
            )}

            <div className="space-y-4">
              <SectionHeading eyebrow="Overview" title="About this product" />
              <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
                {description ? <p>{description}</p> : null}
                {product.description ? <p>{product.description}</p> : null}
                {product.specifications_json ? (
                  <p className="rounded-xl border bg-muted/40 p-4">{product.specifications_json}</p>
                ) : null}
              </div>
            </div>

            {features.length > 0 ? (
              <div className="space-y-4">
                <SectionHeading eyebrow="Features" title="Key features" />
                <ul className="grid gap-2 sm:grid-cols-2">
                  {features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                      <span aria-hidden className="mt-0.5 size-1.5 shrink-0 rounded-full bg-teal-700" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {price ? (
              <div className="space-y-2 rounded-2xl border bg-muted/30 p-5">
                <h2 className="font-semibold">Pricing</h2>
                <p className="text-sm text-muted-foreground">{price}</p>
                {product.price_note ? (
                  <p className="mt-2 text-sm text-muted-foreground">{product.price_note}</p>
                ) : null}
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  This is indicative. Final pricing is confirmed with a written quotation after
                  an assessment.
                </p>
              </div>
            ) : null}
          </div>

          <div className="space-y-8">
            <div className="space-y-4 rounded-2xl border bg-card p-6">
              <h2 className="font-semibold">Product details</h2>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Brand</dt>
                  <dd className="text-right">{brand?.brand_name ?? "Not specified"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Category</dt>
                  <dd className="text-right">{category?.category_name ?? "Not specified"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Model</dt>
                  <dd className="text-right">{product.model ?? "Not specified"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="text-right">{product.status ?? "Not specified"}</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-4 rounded-2xl border bg-card p-6">
              <h2 className="font-semibold">Enquire</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Request a callback to discuss this product with our team.
              </p>
              <CallbackForm id={`product-${slug}-callback`} compact />
            </div>
          </div>
        </div>

        {related.length > 0 ? (
          <section className="mt-16">
            <SectionHeading eyebrow="Related products" title="Products in the same category or brand" />
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {related.map((item) => (
                <Link
                  key={item.product_id}
                  href={`/products/${item.slug}`}
                  className="rounded-2xl border bg-card p-5 transition-colors hover:border-teal-300"
                >
                  <h3 className="font-semibold">{item.product_name}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {item.short_description || item.description || ""}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </Container>

      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
    </>
  );
}
