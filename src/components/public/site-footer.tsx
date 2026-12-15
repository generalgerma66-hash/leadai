import Link from "next/link";
import { Ear, PhoneCall } from "lucide-react";

import {
  legalConfig,
  legalNavigation,
  publicNavigation,
  siteConfig,
} from "@/config/site";

import { Container } from "./container";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-slate-800 bg-slate-950 text-slate-300">
      <Container className="py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <Link href="/" className="flex items-center gap-2.5 font-semibold text-white">
              <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white">
                <Ear aria-hidden className="size-5" />
              </span>
              <span className="font-heading text-base font-bold">{siteConfig.name}</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
              {siteConfig.description}
            </p>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">Explore</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-400">
              {publicNavigation.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="transition-colors hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/search" className="transition-colors hover:text-white">
                  Search hearing aids
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">Company</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-400">
              {legalNavigation.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="transition-colors hover:text-white">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-white">Talk to us</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Prefer a conversation? Request a callback and our team will get in
              touch during working hours.
            </p>
            <Link
              href="/book-callback"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-600/20 px-3.5 py-2 text-sm font-semibold text-teal-300 ring-1 ring-teal-500/30 transition-colors hover:bg-teal-600/30 hover:text-white"
            >
              <PhoneCall aria-hidden className="size-4" />
              Book a callback
            </Link>
            {legalConfig.contactEmail ? (
              <p className="mt-3 text-sm text-slate-400">
                <a
                  href={`mailto:${legalConfig.contactEmail}`}
                  className="transition-colors hover:text-white"
                >
                  {legalConfig.contactEmail}
                </a>
              </p>
            ) : null}
          </div>
        </div>
      </Container>
    </footer>
  );
}
