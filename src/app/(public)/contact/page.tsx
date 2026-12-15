import Link from "next/link";
import { Mail, PhoneCall } from "lucide-react";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { PageHeader } from "@/components/public/page-header";
import { legalConfig, siteConfig } from "@/config/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Contact",
  description:
    "Contact HearLead AI with questions about hearing-aid options. Request a callback or email us.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <>
      <PageHeader
        eyebrow="Contact"
        title="Talk to the HearLead AI team"
        description="The fastest way to reach us is the callback form. Tell us how to contact you and what you would like help with."
        crumbs={[{ name: "Contact", path: "/contact" }]}
      />

      <Container className="grid gap-10 py-12 lg:grid-cols-[0.85fr_1.15fr] lg:py-16">
        <div className="space-y-6">
          <section className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <PhoneCall aria-hidden className="size-4 text-teal-700" />
              Request a callback
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              We call during working hours, usually within one working day. No OTP
              or payment details are needed.
            </p>
            <Link
              href="/book-callback"
              className="mt-3 inline-flex text-sm font-semibold text-teal-700 hover:text-teal-800"
            >
              Go to the callback form →
            </Link>
          </section>

          {legalConfig.contactEmail ? (
            <section className="rounded-2xl border bg-card p-5">
              <h2 className="flex items-center gap-2 font-semibold">
                <Mail aria-hidden className="size-4 text-teal-700" />
                Email
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                <a
                  href={`mailto:${legalConfig.contactEmail}`}
                  className="font-medium text-foreground underline underline-offset-2"
                >
                  {legalConfig.contactEmail}
                </a>
              </p>
            </section>
          ) : null}

          <section className="rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">Company</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {siteConfig.name}.
              {legalConfig.addressLines.length > 0 ? (
                <>
                  <br />
                  {legalConfig.addressLines.map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </>
              ) : null}
            </p>
          </section>

          <p className="text-xs leading-relaxed text-muted-foreground">
            For medical emergencies or urgent ear symptoms, contact a doctor or
            hospital directly. This website is not monitored for emergencies.
          </p>
        </div>

        <CallbackForm id="contact-form" />
      </Container>
    </>
  );
}
