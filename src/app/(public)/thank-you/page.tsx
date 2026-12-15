import Link from "next/link";
import { ArrowRight, Check, Clock, PhoneCall } from "lucide-react";

import { Container } from "@/components/public/container";
import { Button } from "@/components/ui/button";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Request received",
  description: "Your callback request has been received.",
  path: "/thank-you",
  noindex: true,
});

export default function ThankYouPage() {
  return (
    <Container className="flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-teal-100 text-teal-800">
        <Check aria-hidden className="size-8" />
      </span>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight sm:text-4xl">
        Thank you — we have your request
      </h1>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
        Our team will call the number you provided during working hours, usually
        within one working day. Please keep your phone nearby.
      </p>

      <div className="mt-8 grid w-full max-w-xl gap-3 text-left sm:grid-cols-2">
        <div className="rounded-2xl border bg-card p-5">
          <Clock aria-hidden className="size-5 text-teal-700" />
          <h2 className="mt-2 font-semibold">What happens next</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            A short call to understand your needs and explain sensible next steps.
            No obligation to proceed.
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <PhoneCall aria-hidden className="size-5 text-teal-700" />
          <h2 className="mt-2 font-semibold">Did not hear from us?</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            If it has been more than one working day, you can submit the form
            again and we will follow up.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" className="h-11 bg-teal-700 px-5 text-base text-white hover:bg-teal-800">
          <Link href="/hearing-aids">
            Explore hearing aids
            <ArrowRight aria-hidden />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </Container>
  );
}
