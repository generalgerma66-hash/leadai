import { z } from "zod";

import { slugify } from "@/lib/utils/slug";

/**
 * Blog CMS schemas.
 *
 * Editorial flow: draft -> in_review -> approved -> published -> archived.
 * Health-adjacent categories require a qualified professional review
 * (`content:review`) before publishing, and AI-assisted posts can never skip it.
 */

export const BLOG_STATUSES = [
  "draft",
  "in_review",
  "approved",
  "published",
  "archived",
] as const;
export type BlogStatus = (typeof BLOG_STATUSES)[number];

export const BLOG_STATUS_LABELS: Record<BlogStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  approved: "Approved",
  published: "Published",
  archived: "Archived",
};

/**
 * Categories whose copy can touch hearing health. These require a professional
 * reviewer sign-off before they may be published or indexed.
 */
export const HEALTH_REVIEW_CATEGORY_KEYWORDS = [
  "health",
  "medical",
  "hearing care",
  "maintenance",
  "buying guide",
  "comparison",
  "fitting",
  "audiolog",
] as const;

export function categoryRequiresProfessionalReview(category: string | undefined): boolean {
  if (!category) return false;
  const normalized = category.toLowerCase();
  return HEALTH_REVIEW_CATEGORY_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

const sitePath = z
  .string()
  .trim()
  .max(300)
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine((value) => value === undefined || value.startsWith("/"), {
    message: "Canonical path must be a site path starting with /",
  });

const slugField = z
  .string()
  .trim()
  .max(200)
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const tagsField = z
  .union([z.array(z.string().trim().min(1).max(60)), z.string()])
  .optional()
  .transform((value) => {
    if (value === undefined) return [];
    if (Array.isArray(value)) return value.slice(0, 20);
    return value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 20);
  });

const blogWriteFields = {
  title: z.string().trim().min(5, "Title is required").max(200),
  slug: slugField,
  excerpt: z.string().trim().min(20, "Write a short excerpt").max(500),
  contentMarkdown: z.string().trim().min(50, "The article body is required").max(60_000),
  category: z.string().trim().min(2).max(80),
  tags: tagsField,
  metaTitle: z.string().trim().min(5).max(70),
  metaDescription: z.string().trim().min(20).max(180),
  canonicalUrl: sitePath,
  noindex: z.boolean().default(false),
  author: z.string().trim().min(2).max(120),
  heroAlt: optionalText(200),
  featuredImageKey: optionalText(300),
  aiAssisted: z.boolean().default(false),
  aiJobId: optionalText(80),
};

/**
 * AI-assisted drafts must always carry a job reference so reviewers can trace
 * the generated origin.
 */
const requireAiJobReference = <T extends { aiAssisted?: boolean; aiJobId?: string }>(
  value: T,
  context: z.RefinementCtx,
): void => {
  if (value.aiAssisted && !value.aiJobId) {
    context.addIssue({
      code: "custom",
      path: ["aiJobId"],
      message: "AI-assisted content must reference the AI job that produced it",
    });
  }
};

export const blogCreateSchema = z
  .object(blogWriteFields)
  .superRefine(requireAiJobReference)
  .transform((value) => ({
    ...value,
    slug: value.slug ?? slugify(value.title),
  }));

export type BlogCreateInput = z.infer<typeof blogCreateSchema>;

export const blogUpdateSchema = z
  .object({
    title: blogWriteFields.title.optional(),
    slug: slugField,
    excerpt: blogWriteFields.excerpt.optional(),
    contentMarkdown: blogWriteFields.contentMarkdown.optional(),
    category: blogWriteFields.category.optional(),
    tags: tagsField,
    metaTitle: blogWriteFields.metaTitle.optional(),
    metaDescription: blogWriteFields.metaDescription.optional(),
    canonicalUrl: sitePath,
    noindex: z.boolean().optional(),
    author: blogWriteFields.author.optional(),
    heroAlt: optionalText(200),
    featuredImageKey: optionalText(300),
    aiAssisted: z.boolean().optional(),
    aiJobId: optionalText(80),
  })
  .superRefine(requireAiJobReference)
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

export type BlogUpdateInput = z.infer<typeof blogUpdateSchema>;

export function computeReadingMinutes(markdown: string): number {
  const words = markdown
    .replace(/[#*_>`~\-]/g, " ")
    .replace(/\[[^\]]*\]\([^)]*\)/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export function isBlogStatus(value: unknown): value is BlogStatus {
  return typeof value === "string" && (BLOG_STATUSES as readonly string[]).includes(value);
}
