import Image from "next/image";
import { AlertCircle, Check, Info } from "lucide-react";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { priceBands } from "@/config/content";
import { SITE_MEDIA } from "@/config/site-media";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Hearing aid prices in India",
  description:
    "Indicative hearing-aid price bands in India, what affects the final price, and what to confirm before paying. Ranges are guidance, not quotes.",
  path: "/hearing-aid-prices",
  keywords: [
    "hearing aid price India",
    "hearing aid cost",
    "digital hearing aid price",
  ],
});

const priceFactors = [
  {
    title: "Technology level",
    description:
      "More channels, stronger noise handling and advanced features generally cost more.",
  },
  {
    title: "Style and size",
    description:
      "Custom in-canal devices need impressions and skilled manufacturing, which can add cost.",
  },
  {
    title: "Rechargeability",
    description:
      "Rechargeable models usually cost more up front but avoid regular battery purchases.",
  },
  {
    title: "Connectivity",
    description:
      "Bluetooth, TV accessories and app control add convenience and cost.",
  },
  {
    title: "Fitting and follow-up",
    description:
      "Assessment, impressions, programming, reviews and warranty vary by clinic and may be bundled or separate.",
  },
  {
    title: "One aid or two",
    description:
      "If both ears need amplification, two devices are generally recommended, roughly doubling device cost.",
  },
] as const;

export default function HearingAidPricesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Price guidance"
        title="What hearing aids cost in India"
        description="A realistic starting point before you speak to a clinic. Prices below are indicative per-aid ranges and not a quotation."
        crumbs={[
          { name: "Hearing aids", path: "/hearing-aids" },
          { name: "Prices", path: "/hearing-aid-prices" },
        ]}
      />

      <Container className="py-12 lg:py-16">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm leading-relaxed">
          <p className="flex items-start gap-2">
            <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <span>
              These ranges are general guidance for the Indian market. Actual
              prices depend on the model, clinic, city, fitting package, warranty
              and taxes. Always ask for a written quotation.
            </span>
          </p>
        </div>

        <div className="mt-8 grid gap-6 rounded-2xl border bg-card p-6 lg:grid-cols-[1fr_320px] lg:items-center">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold">What is typically included in a package?</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Depending on the clinic, pricing may cover initial assessment, fitting and programming,
              rechargeable charger or starter batteries, warranty support, and follow-up fine-tuning.
              Always ask for a written breakdown before paying.
            </p>
          </div>
          <div className="overflow-hidden rounded-xl border bg-muted/30">
            <Image
              src={SITE_MEDIA["charging-case.jpg"].url}
              alt={SITE_MEDIA["charging-case.jpg"].alt}
              width={800}
              height={600}
              unoptimized
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {priceBands.map((band) => (
            <article key={band.slug} className="rounded-2xl border bg-card p-5">
              <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                {band.label}
              </p>
              <p className="mt-2 text-xl font-semibold">{band.range}</p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {band.summary}
              </p>
              <ul className="mt-4 space-y-1.5 border-t pt-3">
                {band.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-1.5 text-xs text-muted-foreground"
                  >
                    <Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-teal-700" />
                    {feature}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <SectionHeading
          className="mt-12"
          eyebrow="What moves the price"
          title="Six factors behind the final number"
        />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {priceFactors.map((factor) => (
            <div key={factor.title} className="rounded-2xl border bg-card p-5">
              <h3 className="font-semibold">{factor.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {factor.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <SectionHeading
            eyebrow="Before you pay"
            title="Confirm what the price includes"
          />
          <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              Ask for a written breakdown covering the device, fitting, programming
              appointments, warranty, accessories and taxes. If follow-up visits or
              repairs are extra, ask for those costs too.
            </p>
            <p className="rounded-xl border bg-muted/40 p-4 text-foreground">
              <Info aria-hidden className="mr-1.5 inline size-4 text-teal-700" />
              A lower headline price is not a better deal if it excludes fitting
              and follow-up. A hearing aid is only useful when it is properly
              prescribed and adjusted.
            </p>
            <p>
              Be cautious of large upfront payments, pressure to decide on the
              spot, or offers that promise a specific outcome. A reputable
              professional will encourage an assessment first and explain the
              limits of any device.
            </p>
          </div>
        </div>
      </Container>

      <Container className="py-12 lg:py-16">
        <SectionHeading
          eyebrow="Callback"
          title="Request a callback"
          description="Tell us what you are weighing and we will explain typical ranges and what to ask before you commit."
        />
        <div className="mt-6 max-w-xl">
          <CallbackForm id="pricing-callback" compact />
        </div>
      </Container>

      <CtaBand
        title="Get help understanding your options"
        description="Request a callback and we will explain typical ranges and what to ask before you commit."
      />
    </>
  );
}
