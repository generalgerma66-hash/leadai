import Link from "next/link";
import { Check, Clock, PhoneCall, ShieldCheck, X } from "lucide-react";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { PageHeader } from "@/components/public/page-header";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Book a free hearing-aid callback",
  description:
    "Request a free, no-obligation callback about hearing-aid options. Share your name and mobile number; no OTP or payment details required.",
  path: "/book-callback",
  keywords: ["book hearing aid callback", "hearing aid consultation India"],
});

const expectations = [
  "We ask a few questions about what you are experiencing.",
  "We explain hearing-aid styles and realistic price bands.",
  "If appropriate, we explain how to arrange a hearing assessment with a qualified professional.",
  "You decide whether to take any next step.",
] as const;

const notDo = [
  "No OTP or payment details on this form.",
  "No medical diagnosis over the phone.",
  "No obligation to buy anything.",
] as const;

export default function BookCallbackPage() {
  return (
    <>
      <PageHeader
        eyebrow="Free callback"
        title="Request a callback"
        description="A short conversation with our team can save hours of confusing research. Tell us how to reach you and we will call during working hours."
        crumbs={[{ name: "Book a callback", path: "/book-callback" }]}
      />

      <Container className="grid gap-10 py-12 lg:grid-cols-[0.95fr_1.05fr] lg:py-16">
        <div className="space-y-8">
          <section>
            <h2 className="flex items-center gap-2 text-xl font-semibold">
              <PhoneCall aria-hidden className="size-5 text-teal-700" />
              What to expect
            </h2>
            <ul className="mt-4 space-y-3">
              {expectations.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed">
                  <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-teal-700" />
                  <span className="text-muted-foreground">{item}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Clock aria-hidden className="size-4 text-teal-700" />
              When we call
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              We aim to call within one working day during business hours. If you
              request a callback late in the day or on a holiday, expect a call on
              the next working day.
            </p>
          </section>

          <section className="rounded-2xl border bg-card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <ShieldCheck aria-hidden className="size-4 text-teal-700" />
              What we will not do
            </h2>
            <ul className="mt-3 space-y-2">
              {notDo.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm">
                  <X aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Read how we handle your details in our{" "}
              <Link href="/privacy-policy" className="font-medium text-foreground underline underline-offset-2">
                Privacy Notice
              </Link>
              .
            </p>
          </section>

          <p className="text-xs leading-relaxed text-muted-foreground">
            HearLead AI provides information and callback requests. It does not
            provide medical advice, diagnosis or treatment.
          </p>
        </div>

        <CallbackForm id="book-callback-form" />
      </Container>
    </>
  );
}

