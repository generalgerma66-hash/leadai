import Link from "next/link";

import { Container } from "@/components/public/container";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { hearingAidBrands } from "@/config/content";
import { buildMetadata } from "@/lib/seo/metadata";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";

export const metadata = buildMetadata({
  title: "Hearing aid brands",
  description:
    "An overview of major hearing-aid brands and what each is generally known for. Brand names are trademarks of their owners; availability varies.",
  path: "/brands",
  keywords: ["hearing aid brands", "hearing aid brand comparison"],
});

export default async function BrandsPage() {
  const catalog = await tryLoadCatalog();
  const brands =
    catalog.brands.length > 0
      ? catalog.brands.map((brand) => ({
          slug: brand.slug ?? "",
          name: brand.brand_name,
          description: brand.description ?? "",
          focus: brand.seo_description ?? brand.description ?? "",
        }))
      : hearingAidBrands.map((brand) => ({
          slug: brand.slug,
          name: brand.name,
          description: brand.summary,
          focus: brand.focus,
        }));

  return (
    <>
      <PageHeader
        eyebrow="Hearing aid brands"
        title="Major brands and what they are known for"
        description="Brand names are trademarks of their owners. This overview describes general public information about each brand; it is not a comparison or a recommendation."
        crumbs={[{ name: "Hearing aids", path: "/hearing-aids" }, { name: "Brands", path: "/brands" }]}
      />

      <Container className="py-12 lg:py-16">
        <SectionHeading
          eyebrow="Brands"
          title="Public overview"
          description="Each entry uses information that is publicly available about the brand."
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((brand) => (
            <article key={brand.slug} className="rounded-2xl border bg-card p-6">
              <h2 className="font-semibold">{brand.name}</h2>
              {brand.focus ? (
                <p className="mt-1 text-xs font-semibold tracking-wide text-teal-700 uppercase">
                  {brand.focus}
                </p>
              ) : null}
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {brand.description}
              </p>
              {brand.slug ? (
                <Link
                  href={`/brands/${brand.slug}`}
                  className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700"
                >
                  View brand page
                </Link>
              ) : null}
            </article>
          ))}
        </div>
      </Container>
    </>
  );
}
