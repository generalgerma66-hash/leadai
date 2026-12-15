"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Ear, Menu, PhoneCall, Search, X } from "lucide-react";

import { publicNavigation, siteConfig } from "@/config/site";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { Container } from "./container";

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const navItems = publicNavigation.filter((item) => item.href !== "/book-callback");

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-semibold tracking-tight"
          aria-label={`${siteConfig.name} home`}
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-sm">
            <Ear aria-hidden className="size-5" />
          </span>
          <span className="font-heading text-base font-bold sm:text-lg">{siteConfig.name}</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-teal-50 text-teal-900"
                    : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <form action="/search" method="get" className="hidden xl:flex items-center">
            <label htmlFor="header-search" className="sr-only">
              Search hearing aids
            </label>
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id="header-search"
                name="q"
                type="search"
                placeholder="Search hearing aids..."
                className="h-9 w-44 rounded-lg border border-input bg-background pr-3 pl-8 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:w-56 focus:border-ring focus:ring-2 focus:ring-ring/30"
              />
            </div>
          </form>
          <Button asChild size="lg" className="hidden rounded-xl bg-teal-700 text-white shadow-sm hover:bg-teal-800 sm:inline-flex">
            <Link href="/book-callback">
              <PhoneCall aria-hidden />
              Book a callback
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-lg"
            className="lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-navigation"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </Button>
        </div>
      </Container>

      <div
        id="mobile-navigation"
        hidden={!open}
        className="border-t bg-background lg:hidden"
      >
        <Container className="flex flex-col gap-1 py-4">
          <form action="/search" method="get" className="mb-2 flex gap-2">
            <label htmlFor="mobile-search" className="sr-only">
              Search hearing aids
            </label>
            <input
              id="mobile-search"
              name="q"
              type="search"
              placeholder="Search hearing aids..."
              className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ring"
            />
            <Button type="submit" variant="outline" size="sm" className="h-10" onClick={() => setOpen(false)}>
              <Search aria-hidden className="size-4" />
            </Button>
          </form>
          {publicNavigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
        </Container>
      </div>
    </header>
  );
}
