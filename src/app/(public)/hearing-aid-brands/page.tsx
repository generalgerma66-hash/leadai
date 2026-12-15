import { Info, Sparkles } from "lucide-react";

import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { hearingAidBrands } from "@/config/content";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Hearing aid brands in India",
  description:
    "A neutral overview of widely discussed hearing-aid brands, what they tend to focus on, and why brand alone should not decide your choice.",
  path: "/brands",
  keywords: [
    "hearing aid brands India",
    "Signia",
    "Phonak",
    "Oticon",
    "ReSound",
    "Widex",
    "Starkey",
  ],
});

export default function HearingAidBrandsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Hearing aid brands"
        title="Brands matter, but fit matters more"
        description="The same brand can suit one person and not another. Use brand information to ask better questions, not to pick a model on its own."
        crumbs={[
          { name: "Hearing aids", path: "/hearing-aids" },
          { name: "Brands", path: "/brands" },
        ]}
      />

      <Container className="py-12 lg:py-16">
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm leading-relaxed">
          <p className="flex items-start gap-2">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-teal-700" />
            <span>
              Brand names are trademarks of their respective owners. HearLead AI is
              not affiliated with, endorsed by, or an authorised dealer for every
              brand listed. Availability and models vary by location and clinic.
            </span>
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {hearingAidBrands.map((brand) => (
            <article key={brand.slug} className="rounded-2xl border bg-card p-6">
              <span className="flex size-10 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                <Sparkles aria-hidden className="size-5" />
              </span>
              <h2 className="mt-4 font-semibold">{brand.name}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {brand.summary}
              </p>
              <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Often noted for: </span>
                {brand.focus}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <SectionHeading
            eyebrow="Choosing well"
            title="Why the fittest option beats the famous one"
          />
          <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              A premium model that is uncomfortable or poorly adjusted will
              usually perform worse for you than a mid-range model that fits well
              and is tuned to your hearing profile. Fitting skill, follow-up and
              realistic expectations matter as much as the badge on the device.
            </p>
            <p>
              Ask how the professional selected the prescription, what follow-up is
              included, and how adjustments are handled after the first fitting.
              Those answers tell you more than a brand brochure.
            </p>
            <p>
              We do not rank brands or claim that one is best. We help you
              understand the trade-offs so you can have a better conversation with
              a qualified professional.
            </p>
          </div>
        </div>
      </Container>

      <CtaBand
        title="Want help comparing options?"
        description="Request a callback and tell us what matters most to you: discretion, connectivity, rechargeability or budget."
      />
    </>
  );
}

