import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

const priceValue = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .refine((value) => value === undefined || (/^\d+$/.test(value) && Number(value) >= 0), {
    message: "Enter a whole number in INR",
  });

export const PRODUCT_STATUSES = ["draft", "published", "inactive", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const productCreateSchema = z.object({
  product_name: z.string().trim().min(2, "Product name is required").max(200),
  slug: optionalText(200),
  brand_id: optionalText(120),
  category_id: optionalText(120),
  model: optionalText(120),
  short_description: optionalText(400),
  description_markdown: optionalText(8000),
  price_min: priceValue,
  price_max: priceValue,
  price_note: optionalText(300),
  image_key: optionalText(300),
  status: z.enum(PRODUCT_STATUSES).default("draft"),
  is_featured: z.boolean().default(false),
});

export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const productUpdateSchema = z
  .object({
    product_name: z.string().trim().min(2).max(200).optional(),
    slug: optionalText(200),
    brand_id: optionalText(120),
    category_id: optionalText(120),
    model: optionalText(120),
    short_description: optionalText(400),
    description_markdown: optionalText(8000),
    price_min: priceValue,
    price_max: priceValue,
    price_note: optionalText(300),
    image_key: optionalText(300),
    status: z.enum(PRODUCT_STATUSES).optional(),
    is_featured: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
