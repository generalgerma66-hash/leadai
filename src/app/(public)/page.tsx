import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  Check,
  Clock,
  Ear,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { FaqList } from "@/components/public/faq-list";
import { JsonLd } from "@/components/public/json-ld";
import { SectionHeading } from "@/components/public/section-heading";
import { Button } from "@/components/ui/button";
import {
  hearingAidBrands,
  hearingAidTypes,
  homeFaqs,
  howItWorks,
  priceBands,
  trustPoints,
} from "@/config/content";
import { siteConfig } from "@/config/site";
import { getHearingAidTypeImage, SITE_MEDIA } from "@/config/site-media";
import { loadPublishedBlogPosts } from "@/features/blog/blog.public";
import { tryLoadCatalog } from "@/features/catalog/catalog.service";
import { listPublishedLocations } from "@/features/locations/location.service";
import { formatProductPrice } from "@/features/catalog/product.utils";
import { faqJsonLd } from "@/lib/seo/jsonld";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Hearing aid guidance in India",
  description:
    "Understand hearing-aid types, brands and price ranges, then request a free, no-obligation callback from the HearLead AI team.",
  path: "/",
  keywords: [
    "hearing aids India",
    "hearing aid price",
    "hearing test",
    "hearing aid callback",
  ],
});

const startCards = [
  {
    href: "/hearing-aid-categories",
    icon: AudioLines,
    title: "Hearing aid types",
    description:
      "Compare behind-the-ear, in-canal and bone-conduction options in plain language.",
  },
  {
    href: "/brands",
    icon: Sparkles,
    title: "Hearing aid brands",
    description:
      "See what major brands are known for, and why the best choice is personal.",
  },
  {
    href: "/hearing-aid-prices",
    icon: Ear,
    title: "Price guidance",
    description:
      "Understand typical price bands in India before you speak to anyone.",
  },
  {
    href: "/blog",
    icon: MessageCircle,
    title: "Guides and articles",
    description:
      "Practical explanations of fittings, features and day-to-day hearing care.",
  },
] as const;

const values = [
  {
    icon: Stethoscope,
    title: "Guidance before sales",
    description:
      "We explain how hearing aids are assessed and fitted, so you can make an informed decision without pressure.",
  },
  {
    icon: ShieldCheck,
    title: "Privacy by design",
    description:
      "The callback form asks for the minimum: your name, mobile number and consent. No OTP, card or payment details.",
  },
  {
    icon: Clock,
    title: "A human follow-up",
    description:
      "A real person calls during working hours to understand your situation and answer your questions.",
  },
  {
    icon: MapPin,
    title: "Built for India",
    description:
      "Content and price guidance are written for Indian customers, with support for Indian mobile numbers.",
  },
] as const;

const choosingSteps = [
  {
    title: "Start with an assessment",
    description:
      "Confirm the type and degree of hearing loss, and whether any symptom needs medical attention first.",
  },
  {
    title: "Describe everyday listening",
    description:
      "Quiet conversation, television, work, phone calls, traffic and group settings place different demands on a device.",
  },
  {
    title: "Check comfort and handling",
    description:
      "Consider dexterity, visibility, glasses, ear shape and how easy the controls or charging feel.",
  },
  {
    title: "Compare only helpful features",
    description:
      "Rechargeability, connectivity, noise handling and accessories matter only when they match your situations.",
  },
  {
    title: "Confirm the whole cost",
    description:
      "Ask what the price includes for fitting, appointments, warranty, repairs, accessories and batteries or charging.",
  },
] as const;

function isFeatured(value?: string): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes";
}

export default async function HomePage() {
  const [catalog, latestArticlesAll, publishedLocations] = await Promise.all([
    tryLoadCatalog(),
    loadPublishedBlogPosts(),
    listPublishedLocations(),
  ]);
  const featuredProducts = catalog.products.filter((product) => isFeatured(product.is_featured)).slice(0, 3);
  const brandNames = new Map(catalog.brands.map((brand) => [brand.brand_id, brand.brand_name]));
  const displayBrands =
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
  const latestArticles = [...latestArticlesAll]
    .sort((a, b) => b.published.localeCompare(a.published))
    .slice(0, 3);
  const locationGroups = new Map<string, typeof publishedLocations>();
  for (const location of publishedLocations) {
    if (!location.stateSlug || !location.citySlug) continue;
    const existing = locationGroups.get(location.stateSlug) ?? [];
    existing.push(location);
    locationGroups.set(location.stateSlug, existing);
  }
  const configuredStates = [...locationGroups.entries()];

  return (
    <>
      <JsonLd data={faqJsonLd(homeFaqs)} />

      <section className="relative overflow-hidden border-b bg-gradient-to-b from-teal-50/90 via-teal-50/30 to-background">
        <div className="pointer-events-none absolute -top-24 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-teal-400/10 blur-3xl" aria-hidden />
        <Container className="relative grid gap-10 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-start lg:py-20">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-teal-200/90 bg-white/85 px-3.5 py-1 text-xs font-bold tracking-wider text-teal-800 uppercase shadow-2xs">
              <Ear aria-hidden className="size-3.5" />
              Hearing care, without pressure
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-balance text-foreground sm:text-5xl">
              Clearer hearing starts with a conversation.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
              Understand hearing-aid types, brands and realistic price ranges
              before you decide anything. When you are ready, request a free
              callback from our team.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="h-11 bg-teal-700 px-5 text-base text-white hover:bg-teal-800"
              >
                <Link href="/book-callback">
                  Book a free callback
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-11 px-5 text-base"
              >
                <Link href="/hearing-aids">Explore hearing aids</Link>
              </Button>
            </div>

            <ul className="mt-7 space-y-2.5">
              {trustPoints.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2 text-sm text-muted-foreground"
                >
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-teal-700" />
                  {point}
                </li>
              ))}
            </ul>

            <p className="mt-7 max-w-md text-xs leading-relaxed text-muted-foreground">
              {siteConfig.name} provides information and callback requests. It is
              not a medical service and does not replace an assessment by a
              qualified hearing professional.
            </p>
          </div>

          <div className="space-y-6">
            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <Image
                src={SITE_MEDIA["hero-hearing-care.jpg"].url}
                alt={SITE_MEDIA["hero-hearing-care.jpg"].alt}
                width={1200}
                height={675}
                unoptimized
                priority
                className="aspect-video w-full object-cover"
              />
            </div>
            <CallbackForm id="home-callback" />
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <SectionHeading
            eyebrow="Start here"
            title="Where would you like to begin?"
            description="Four short paths to the information most people ask us about."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {startCards.map((card) => (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-2xl border bg-card p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:bg-teal-50/40 hover:shadow-md"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                  <card.icon aria-hidden className="size-5" />
                </span>
                <h3 className="mt-4 font-semibold text-foreground">{card.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {card.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
                  Read more
                  <ArrowRight
                    aria-hidden
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-y bg-muted/30 py-16">
        <Container>
          <SectionHeading
            eyebrow="How it works"
            title="A simple, unhurried process"
            description="No checkout, no pressure. Just a conversation about what makes sense for you."
          />
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {howItWorks.map((item) => (
              <div key={item.step} className="rounded-2xl border bg-card p-6 shadow-2xs transition-shadow hover:shadow-sm">
                <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-sm font-bold text-white shadow-xs">
                  {item.step}
                </span>
                <h3 className="mt-4 font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Hearing aid types"
              title="The right style depends on your hearing profile"
              description="These are the main families you will hear about. A qualified professional can confirm what suits you."
            />
            <Button asChild variant="outline">
              <Link href="/hearing-aid-categories">
                Compare all types
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hearingAidTypes.map((type) => {
              const image = getHearingAidTypeImage(type.slug);
              return (
                <article key={type.slug} className="overflow-hidden rounded-2xl border bg-card">
                  <div className="aspect-[16/10] w-full overflow-hidden border-b bg-muted/30">
                    <Image
                      src={image.url}
                      alt={image.alt}
                      width={800}
                      height={500}
                      unoptimized
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-5">
                    <div className="flex items-center gap-2">
                      <AudioLines aria-hidden className="size-4 text-teal-700" />
                      <h3 className="font-semibold">{type.name}</h3>
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                      {type.summary}
                    </p>
                    <p className="mt-3 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
                      <span className="font-semibold text-foreground">Best for: </span>
                      {type.bestFor}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Featured products"
              title="Products flagged in the catalogue"
              description="Only products present in the catalogue data are shown. Prices are indicative and confirmed with a written quotation."
            />
            <Button asChild variant="outline">
              <Link href="/products">
                Browse products
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          {featuredProducts.length > 0 ? (
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {featuredProducts.map((product) => (
                <Link
                  key={product.product_id}
                  href={`/products/${product.slug}`}
                  className="rounded-2xl border bg-card p-5 transition-colors hover:border-teal-300 hover:bg-teal-50/40"
                >
                  <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                    {brandNames.get(product.brand_id ?? "") ?? "Hearing aid"}
                  </p>
                  <h3 className="mt-2 font-semibold">{product.product_name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {product.short_description || product.description || ""}
                  </p>
                  <p className="mt-3 border-t pt-3 text-sm font-semibold">
                    {formatProductPrice(product) ?? "Price on request"}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-6 rounded-xl border bg-muted/40 p-4 text-sm text-muted-foreground">
              No featured products are flagged yet. You can still browse the product catalogue or
              request a callback for current options.
            </p>
          )}
        </Container>
      </section>

      <section className="border-y bg-muted/30 py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Brands"
              title="Major hearing-aid brands"
              description="Brand names are trademarks of their owners. Use this as a starting point, not a recommendation."
            />
            <Button asChild variant="outline">
              <Link href="/brands">
                View all brands
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {displayBrands.slice(0, 6).map((brand) => (
              <article key={brand.slug || brand.name} className="rounded-2xl border bg-card p-5">
                <h3 className="font-semibold">{brand.name}</h3>
                {brand.focus ? (
                  <p className="mt-1 text-xs font-semibold tracking-wide text-teal-700 uppercase">{brand.focus}</p>
                ) : null}
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{brand.description}</p>
                {brand.slug ? (
                  <Link
                    href={`/brands/${brand.slug}`}
                    className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700"
                  >
                    Brand page
                    <ArrowRight aria-hidden className="size-4" />
                  </Link>
                ) : null}
              </article>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-b bg-muted/30 py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Price guidance"
              title="What hearing aids typically cost in India"
              description="Indicative per-aid ranges, not a quote. Final pricing depends on the model, features, fitting and warranty."
            />
            <Button asChild variant="outline">
              <Link href="/hearing-aid-prices">
                Full price guide
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {priceBands.map((band) => (
              <div key={band.slug} className="rounded-2xl border bg-card p-5">
                <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                  {band.label}
                </p>
                <p className="mt-2 text-lg font-semibold">{band.range}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {band.summary}
                </p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <SectionHeading
            eyebrow="Why HearLead AI"
            title="Straight answers, then your choice"
            description="You should not have to decode jargon or sit through a hard sell to understand your options."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {values.map((value) => (
              <div
                key={value.title}
                className="flex gap-4 rounded-2xl border bg-card p-5"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                  <value.icon aria-hidden className="size-5" />
                </span>
                <div>
                  <h3 className="font-semibold">{value.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {value.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-y bg-muted/30 py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="How to choose"
              title="Choose by hearing profile, not headline claims"
              description="Use these questions to compare suitable options before you commit."
            />
            <Button asChild variant="outline">
              <Link href="/hearing-aid-guide">
                Read the guide
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {choosingSteps.map((step, index) => (
              <li key={step.title} className="rounded-2xl border bg-card p-5">
                <span className="flex size-8 items-center justify-center rounded-full bg-teal-700 text-sm font-semibold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-4 font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading
              eyebrow="Learn"
              title="Hearing care guides and articles"
              description="Plain-language explanations of fittings, features, prices and day-to-day hearing care."
            />
            <Button asChild variant="outline">
              <Link href="/blog">
                View all articles
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {latestArticles.map((article) => (
              <Link
                key={article.slug}
                href={`/blog/${article.slug}`}
                className="rounded-2xl border bg-card p-6 transition-colors hover:border-teal-300 hover:bg-teal-50/40"
              >
                <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">{article.category}</p>
                <h3 className="mt-2 font-semibold leading-snug">{article.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{article.description}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
                  Read guide
                  <ArrowRight aria-hidden className="size-4" />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-y bg-muted/30 py-16">
        <Container>
          <SectionHeading
            eyebrow="Pan-India service coverage"
            title="Callback support across India"
            description="City-specific service details are published only where they are configured in the platform data. We do not list branches, clinics or local staff unless verified details are recorded."
          />
          {configuredStates.length > 0 ? (
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {configuredStates.map(([stateSlug, locations]) => (
                <div key={stateSlug} className="rounded-2xl border bg-card p-5">
                  <h3 className="font-semibold">{locations[0]?.state ?? stateSlug}</h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {locations.map((location) => (
                      <Link
                        key={location.id}
                        href={`/hearing-aids-in/${stateSlug}/${location.citySlug}`}
                        className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-3 py-1 text-sm text-muted-foreground transition-colors hover:border-teal-300 hover:text-foreground"
                      >
                        <MapPin aria-hidden className="size-3.5 text-teal-700" />
                        {location.city ?? location.citySlug}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Callback requests can be submitted from anywhere in India. Location pages appear here
              only after verified service-area details are configured.
            </p>
          )}
        </Container>
      </section>

      <section className="py-16">
        <Container className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <SectionHeading
            eyebrow="Request a callback"
            title="Talk through your options"
            description="Share the minimum details and our team will call during working hours. No OTP, card or payment details are requested."
          />
          <CallbackForm id="home-callback-section" compact />
        </Container>
      </section>

      <section className="pb-16">
        <Container>
          <SectionHeading
            eyebrow="Common questions"
            title="Answers before you ask"
            description="If your question is not here, request a callback and we will do our best to help."
          />
          <div className="mt-8">
            <FaqList items={homeFaqs} />
          </div>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}

