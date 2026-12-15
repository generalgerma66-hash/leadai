import Image from "next/image";
import Link from "next/link";
import { ArrowRight, AudioLines, Ear, Sparkles } from "lucide-react";

import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { FaqList } from "@/components/public/faq-list";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { homeFaqs } from "@/config/content";
import { SITE_MEDIA } from "@/config/site-media";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Hearing aids explained",
  description:
    "A plain-language starting point for hearing aids: how assessment works, the main styles, what brands differ on and how prices are structured.",
  path: "/hearing-aids",
  keywords: ["hearing aids", "hearing aid guide India", "hearing assessment"],
});

const paths = [
  {
    href: "/hearing-aid-categories",
    icon: AudioLines,
    title: "Compare styles",
    description:
      "BTE, RIC, ITE, CIC and bone-conduction options, with who each style tends to suit.",
  },
  {
    href: "/brands",
    icon: Sparkles,
    title: "Understand brands",
    description:
      "What major brands are generally known for, and why brand alone should not decide it.",
  },
  {
    href: "/hearing-aid-prices",
    icon: Ear,
    title: "See price bands",
    description:
      "Indicative Indian price ranges and the factors that move the final price.",
  },
] as const;

const questions = [
  "What kind of hearing loss do I have, and in which ear?",
  "Which styles are suitable for my ear shape and dexterity?",
  "What is included in the price: fitting, follow-up, warranty and accessories?",
  "How are settings adjusted after the first fitting?",
  "What ongoing costs should I expect for batteries, domes or repairs?",
  "Can I trial a model before committing?",
] as const;

export default function HearingAidsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Hearing aids"
        title="Start with your hearing, not a product"
        description="Hearing aids are one part of hearing care. The right choice starts with an assessment, then a conversation about your lifestyle, comfort and budget."
        crumbs={[{ name: "Hearing aids", path: "/hearing-aids" }]}
      />

      <Container className="py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-6">
            <SectionHeading
              eyebrow="The basics"
              title="What a hearing aid can and cannot do"
            />
            <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
              <Image
                src={SITE_MEDIA["hero-hearing-care.jpg"].url}
                alt={SITE_MEDIA["hero-hearing-care.jpg"].alt}
                width={1200}
                height={675}
                unoptimized
                className="aspect-video w-full object-cover"
              />
            </div>
          </div>
          <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              A hearing aid is a small electronic device that amplifies and
              processes sound. Modern devices can improve access to speech and
              everyday sounds for many people, but they do not restore natural
              hearing. Results depend on the type and degree of hearing loss, the
              fitting, and how consistently the device is worn.
            </p>
            <p>
              Hearing aids are fitted after an assessment by a qualified
              professional. The assessment helps identify the type and degree of
              hearing loss, checks for conditions that need medical attention, and
              guides the prescription.
            </p>
            <p className="rounded-xl border bg-muted/40 p-4 text-foreground">
              If you have sudden hearing loss, ear pain, discharge, dizziness or
              ringing that began recently, see a doctor promptly. Do not rely on a
              website or a hearing aid to assess those symptoms.
            </p>
          </div>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {paths.map((path) => (
            <Link
              key={path.href}
              href={path.href}
              className="group rounded-2xl border bg-card p-6 transition-colors hover:border-teal-300 hover:bg-teal-50/40"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                <path.icon aria-hidden className="size-5" />
              </span>
              <h2 className="mt-4 font-semibold">{path.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {path.description}
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-700">
                Explore
                <ArrowRight
                  aria-hidden
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </Link>
          ))}
        </div>
      </Container>

      <section className="border-y bg-muted/30 py-12">
        <Container>
          <SectionHeading
            eyebrow="Before you buy"
            title="Questions worth asking"
            description="A good fitting conversation should make room for all of these."
          />
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {questions.map((question) => (
              <li
                key={question}
                className="rounded-xl border bg-card px-4 py-3 text-sm leading-relaxed"
              >
                {question}
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <Container className="py-12 lg:py-16">
        <SectionHeading eyebrow="Common questions" title="Hearing aid FAQs" />
        <div className="mt-6">
          <FaqList items={homeFaqs.slice(0, 4)} />
        </div>
      </Container>

      <CtaBand
        title="Not sure where to start?"
        description="Tell us what you are experiencing and we will help you work out a sensible next step."
      />
    </>
  );
}

