import { z } from "zod";

import { slugify } from "@/lib/utils/slug";

/**
 * Location SEO schemas.
 *
 * A location page exists only for a genuinely serviceable area with unique,
 * verified content. Publishing requires service confirmation, substantive copy
 * and a recorded reviewer sign-off. Physical-clinic details are mandatory when
 * the location claims a physical branch.
 */

export const LOCATION_STATUSES = [
  "draft",
  "in_review",
  "approved",
  "published",
  "archived",
] as const;
export type LocationStatus = (typeof LOCATION_STATUSES)[number];

export const LOCATION_STATUS_LABELS: Record<LocationStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  approved: "Approved",
  published: "Published",
  archived: "Archived",
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

const locationWriteFields = {
  state: z.string().trim().min(2, "State is required").max(120),
  city: z.string().trim().min(2, "City is required").max(120),
  serviceArea: optionalText(300),
  serviceAvailable: z.boolean().default(false),
  pageTitle: optionalText(120),
  h1: optionalText(200),
  description: z.string().trim().min(20, "Write a short description").max(500),
  contentMarkdown: z.string().trim().min(50, "Add substantive content").max(40_000),
  isPhysicalClinic: z.boolean().default(false),
  clinicName: optionalText(200),
  clinicAddress: optionalText(500),
  clinicPhone: optionalText(40),
  clinicMapUrl: optionalText(500),
  seoTitle: optionalText(70),
  seoDescription: optionalText(180),
};

export const locationCreateSchema = z
  .object(locationWriteFields)
  .transform((value) => ({
    ...value,
    stateSlug: slugify(value.state),
    citySlug: slugify(value.city),
    slug: `${slugify(value.state)}/${slugify(value.city)}`,
  }));

export type LocationCreateInput = z.infer<typeof locationCreateSchema>;

export const locationUpdateSchema = z
  .object({
    state: z.string().trim().min(2).max(120).optional(),
    city: z.string().trim().min(2).max(120).optional(),
    serviceArea: optionalText(300),
    serviceAvailable: z.boolean().optional(),
    pageTitle: optionalText(120),
    h1: optionalText(200),
    description: z.string().trim().min(20).max(500).optional(),
    contentMarkdown: z.string().trim().min(50).max(40_000).optional(),
    isPhysicalClinic: z.boolean().optional(),
    clinicName: optionalText(200),
    clinicAddress: optionalText(500),
    clinicPhone: optionalText(40),
    clinicMapUrl: optionalText(500),
    seoTitle: optionalText(70),
    seoDescription: optionalText(180),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

export type LocationUpdateInput = z.infer<typeof locationUpdateSchema>;

/** Approximate uniqueness check: strips templated boilerplate for comparison. */
export function locationContentWordCount(markdown: string | undefined): number {
  return (markdown ?? "").replace(/[#*_>`~\-]/g, " ").split(/\s+/).filter(Boolean).length;
}
