import Image from "next/image";
import Link from "next/link";

import { Container } from "@/components/public/container";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { getHearingAidTypeImage } from "@/config/site-media";
import { buildMetadata } from "@/lib/seo/metadata";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";
import type { ProductRow } from "@/lib/google-sheets/products";

export const metadata = buildMetadata({
  title: "Hearing aid products",
  description:
    "Browse the hearing-aid products in our catalogue. Product details, prices and availability are confirmed with a written quotation.",
  path: "/products",
  keywords: ["hearing aid products", "hearing aids for sale"],
});

function formatProductPrice(product: ProductRow): string | undefined {
  if (product.price_min !== undefined || product.price_max !== undefined) {
    const min = product.price_min !== undefined ? Number(product.price_min) : undefined;
    const max = product.price_max !== undefined ? Number(product.price_max) : undefined;
    if (min !== undefined && max !== undefined) return `₹${min.toLocaleString("en-IN")} – ₹${max.toLocaleString("en-IN")}`;
    if (min !== undefined) return `₹${min.toLocaleString("en-IN")}`;
    if (max !== undefined) return `₹${max.toLocaleString("en-IN")}`;
  }
  if (product.price !== undefined && product.price !== "") return String(product.price);
  if (product.price_note) return product.price_note;
  return undefined;
}

export default async function ProductsPage() {
  const catalog = await tryLoadCatalog();
  const categoryNames = new Map(catalog.categories.map((category) => [category.category_id, category.category_name]));
  const brandNames = new Map(catalog.brands.map((brand) => [brand.brand_id, brand.brand_name]));

  return (
    <>
      <PageHeader
        eyebrow="Hearing aid products"
        title="The hearing-aid product catalogue"
        description="Products are listed from the catalogue. Prices are indicative and confirmed with a written quotation. This site does not offer a checkout."
        crumbs={[{ name: "Hearing aids", path: "/hearing-aids" }, { name: "Products", path: "/products" }]}
      />

      <Container className="py-12 lg:py-16">
        <SectionHeading
          eyebrow="Catalogue"
          title="Products available in the catalogue"
          description="Only products that are present in the data are listed. Nothing is invented here."
        />
        {catalog.products.length === 0 ? (
          <p className="mt-6 rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
            The product catalogue is not available right now. Please request a callback and we
            will help you with current options.
          </p>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.products.map((product) => {
              const categoryName = categoryNames.get(product.category_id ?? "") ?? product.category_id ?? "";
              const fallbackImage = getHearingAidTypeImage(categoryName.toLowerCase());
              return (
                <article key={product.product_id} className="overflow-hidden rounded-2xl border bg-card">
                  <div className="aspect-[16/10] w-full overflow-hidden border-b bg-muted/30">
                    <Image
                      src={fallbackImage.url}
                      alt={product.product_name}
                      width={800}
                      height={500}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-6">
                    <h2 className="font-semibold">{product.product_name}</h2>
                    <p className="mt-1 text-xs font-semibold tracking-wide text-teal-700 uppercase">
                      {brandNames.get(product.brand_id ?? "") ?? product.brand_id ?? "Unbranded"}
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                      {categoryName}
                    </p>
                    <p className="mt-3 text-sm font-semibold">
                      {formatProductPrice(product) ?? "Price on request"}
                    </p>
                    {product.slug ? (
                      <Link
                        href={`/products/${product.slug}`}
                        className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700"
                      >
                        View product
                      </Link>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Container>
    </>
  );
}
