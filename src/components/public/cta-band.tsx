import Link from "next/link";
import { ArrowRight, PhoneCall } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { Container } from "./container";

export function CtaBand({
  title = "Ready to talk it through?",
  description = "Request a free, no-obligation callback. We will answer your questions and suggest sensible next steps.",
  className,
}: {
  title?: string;
  description?: string;
  className?: string;
}) {
  return (
    <section className={cn("py-16", className)}>
      <Container>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-900 via-teal-800 to-slate-900 px-6 py-11 text-white shadow-lg sm:px-10 lg:flex lg:items-center lg:justify-between lg:gap-10">
          <div className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-teal-500/15 blur-3xl" aria-hidden />
          <div className="relative max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-teal-50/90 sm:text-base">
              {description}
            </p>
          </div>
          <div className="relative mt-6 flex flex-col gap-3 sm:flex-row lg:mt-0 lg:shrink-0">
            <Button
              asChild
              size="lg"
              className="h-11 rounded-xl bg-white px-5 text-base font-semibold text-teal-950 shadow-sm hover:bg-teal-50"
            >
              <Link href="/book-callback">
                <PhoneCall aria-hidden />
                Book a callback
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-11 rounded-xl border-white/25 bg-white/5 px-5 text-base text-white hover:bg-white/15 hover:text-white"
            >
              <Link href="/hearing-aid-prices">
                See price guidance
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
