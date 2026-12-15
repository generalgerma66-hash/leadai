/**
 * Brand, legal and navigation constants.
 *
 * These are static, non-secret values. Anything that can change per environment
 * (URLs, indexing policy) belongs in `src/config/env.ts`.
 */

export const siteConfig = {
  name: "HearLead AI",
  legalName: "HearLead AI",
  tagline: "Clearer hearing starts with a conversation.",
  description:
    "Explore hearing-aid types, brands and pricing guidance, and request a voluntary callback from our team.",
  locale: "en-IN",
  timeZone: "Asia/Kolkata",
  currency: "INR",
  copyrightYear: 2026,
} as const;

export const legalConfig = {
  /** Publish only verified details. Leave blank until confirmed. */
  contactEmail: "",
  contactPhone: "",
  whatsapp: "",
  addressLines: [] as string[],
} as const;

export const publicNavigation = [
  { label: "Home", href: "/" },
  { label: "Hearing aids", href: "/hearing-aids" },
  { label: "Brands", href: "/brands" },
  { label: "Hearing Aid Prices", href: "/hearing-aid-prices" },
  { label: "Hearing Aid Guide", href: "/hearing-aid-guide" },
  { label: "Blog", href: "/blog" },
  { label: "Contact Us", href: "/contact" },
  { label: "Request a Callback", href: "/book-callback" },
] as const;

export const legalNavigation = [
  { label: "About", href: "/about-us" },
  { label: "Contact", href: "/contact" },
  { label: "Privacy", href: "/privacy-policy" },
  { label: "Terms", href: "/terms-and-conditions" },
  { label: "Disclaimer", href: "/disclaimer" },
] as const;

