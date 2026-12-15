import Image from "next/image";

import { Container } from "@/components/public/container";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { SITE_MEDIA } from "@/config/site-media";
import { buildMetadata } from "@/lib/seo/metadata";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";

export const metadata = buildMetadata({
  title: "Hearing aid guide",
  description:
    "A plain-language guide to hearing aids: what they are, how they are assessed and fitted, and how to choose between options.",
  path: "/hearing-aid-guide",
  keywords: ["hearing aid guide", "hearing aid explained"],
});

const fallbackParagraphs = [
  "Hearing aids are devices that amplify sound for people with hearing loss. They do not restore natural hearing, and they work best when the type and degree of hearing loss are known.",
  "A hearing aid is usually fitted after a hearing assessment by a qualified professional. The assessment checks whether a hearing aid is suitable, and if so, which style and options fit your hearing profile.",
  "General guidance about styles, brands and price ranges is published here. Choosing a specific product always starts with an assessment and a conversation with a professional.",
];

function renderContent(content: string | undefined): string[] {
  if (!content) return [];
  return content
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

export default async function HearingAidGuidePage() {
  const catalog = await tryLoadCatalog();
  const page = catalog.pages.find((item) => item.path === "/hearing-aid-guide");

  const title = page?.title || "Hearing aid guide";
  const description = page?.excerpt || page?.seo_description || "A plain-language guide to hearing aids.";
  const content = page?.content_markdown
    ? renderContent(page.content_markdown)
    : fallbackParagraphs;

  return (
    <>
      <PageHeader
        eyebrow="Hearing aid guide"
        title={title}
        description={description}
        crumbs={[{ name: "Hearing aids", path: "/hearing-aids" }, { name: "Guide", path: "/hearing-aid-guide" }]}
      />

      <Container className="py-12 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
          <div>
            <SectionHeading eyebrow="Guide" title="What you should know" />
            <div className="mt-8 space-y-4 text-sm leading-relaxed text-muted-foreground">
              {content.map((block, index) => (
                <p key={index}>{block}</p>
              ))}
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
            <Image
              src={SITE_MEDIA["charging-case.jpg"].url}
              alt={SITE_MEDIA["charging-case.jpg"].alt}
              width={1000}
              height={750}
              unoptimized
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        </div>
      </Container>
    </>
  );
}
