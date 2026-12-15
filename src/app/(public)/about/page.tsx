import Link from "next/link";
import { Check, ShieldCheck, Stethoscope, X } from "lucide-react";

import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { siteConfig } from "@/config/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "About HearLead AI",
  description:
    "Why HearLead AI exists, the principles we work by, and how we handle hearing-aid information and callback requests.",
  path: "/about-us",
});

const principles = [
  {
    icon: Stethoscope,
    title: "Assessment before devices",
    description:
      "Hearing aids should follow a qualified assessment, not replace it. We point people toward that process.",
  },
  {
    icon: ShieldCheck,
    title: "Consent and privacy",
    description:
      "We ask for the minimum contact details, record consent, and keep access to enquiry data restricted.",
  },
  {
    icon: Check,
    title: "Clear, honest information",
    description:
      "No invented reviews, no guaranteed outcomes and no pretend discounts. Just useful explanations.",
  },
] as const;

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="Hearing care information should be easier to understand"
        description={`${siteConfig.name} is built to help people in India research hearing-aid options and start a conversation without pressure.`}
        crumbs={[{ name: "About", path: "/about-us" }]}
      />

      <Container className="py-12 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <SectionHeading eyebrow="Why we exist" title="The problem we are trying to fix" />
          <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              Hearing-aid research is often noisy. Prices are opaque, brand claims
              are hard to compare, and it can be difficult to know whether you need
              a test, a device, or simply a conversation.
            </p>
            <p>
              We publish plain-language guidance on styles, brands and price bands,
              then offer a free callback so you can ask questions before committing
              to anything.
            </p>
            <p>
              We are not a clinic and we do not diagnose. Assessments and fittings
              are carried out by qualified professionals. Our role is to make the
              first step clearer.
            </p>
          </div>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {principles.map((principle) => (
            <div key={principle.title} className="rounded-2xl border bg-card p-6">
              <span className="flex size-10 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                <principle.icon aria-hidden className="size-5" />
              </span>
              <h2 className="mt-4 font-semibold">{principle.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {principle.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 grid gap-6 rounded-2xl border bg-muted/30 p-6 sm:grid-cols-2 sm:p-8">
          <div>
            <h2 className="font-semibold">What we do</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                "Publish general guidance on hearing-aid styles, brands and price bands.",
                "Take callback requests with explicit consent.",
                "Explain sensible next steps, including hearing assessments.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-muted-foreground">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-teal-700" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-semibold">What we do not do</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                "Diagnose or treat medical conditions.",
                "Sell hearing aids through an online checkout.",
                "Guarantee a particular hearing outcome.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 text-muted-foreground">
                  <X aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-8 text-sm text-muted-foreground">
          Read our{" "}
          <Link href="/disclaimer" className="font-medium text-foreground underline underline-offset-2">
            disclaimer
          </Link>{" "}
          and{" "}
          <Link href="/privacy-policy" className="font-medium text-foreground underline underline-offset-2">
            privacy notice
          </Link>
          .
        </p>
      </Container>

      <CtaBand
        title="Have a question?"
        description="Request a callback and we will do our best to point you in the right direction."
      />
    </>
  );
}

