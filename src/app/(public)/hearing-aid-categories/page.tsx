import { Container } from "@/components/public/container";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { hearingAidTypes } from "@/config/content";
import { buildMetadata } from "@/lib/seo/metadata";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";

export const metadata = buildMetadata({
  title: "Hearing aid categories",
  description:
    "Browse hearing-aid categories: behind-the-ear, receiver-in-canal, bone conduction and other styles, with guidance on who each category tends to suit.",
  path: "/hearing-aid-categories",
  keywords: ["hearing aid categories", "hearing aid types India"],
});

export default async function HearingAidCategoriesPage() {
  const catalog = await tryLoadCatalog();
  const categories =
    catalog.categories.length > 0
      ? catalog.categories.map((category) => ({
          slug: category.slug ?? "",
          name: category.category_name,
          description: category.description ?? "",
          type: category.category_type ?? "",
        }))
      : hearingAidTypes.map((type) => ({
          slug: type.slug,
          name: type.name,
          description: type.summary,
          type: "Style",
        }));

  return (
    <>
      <PageHeader
        eyebrow="Hearing aid categories"
        title="The main hearing-aid categories"
        description="Categories group hearing aids by style. Which category fits you depends on your hearing profile, lifestyle and comfort, so use them as a starting point for a conversation."
        crumbs={[
          { name: "Hearing aids", path: "/hearing-aids" },
          { name: "Categories", path: "/hearing-aid-categories" },
        ]}
      />

      <Container className="py-12 lg:py-16">
        <SectionHeading
          eyebrow="Categories"
          title="What each category means"
          description="A category describes a style and the kinds of hearing loss it is commonly considered for. It is not a recommendation by itself."
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <article key={category.slug} className="rounded-2xl border bg-card p-6">
              <h2 className="font-semibold">{category.name}</h2>
              {category.type ? (
                <p className="mt-1 text-xs font-semibold tracking-wide text-teal-700 uppercase">
                  {category.type}
                </p>
              ) : null}
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {category.description}
              </p>
            </article>
          ))}
        </div>
      </Container>
    </>
  );
}
