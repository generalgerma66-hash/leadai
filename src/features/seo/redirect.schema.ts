import { z } from "zod";

export const REDIRECT_STATUS_CODES = [301, 302, 307, 308] as const;
export type RedirectStatusCode = (typeof REDIRECT_STATUS_CODES)[number];

const pathField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(500)
    .transform((value) => (value.startsWith("/") ? value : `/${value}`));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

export const redirectCreateSchema = z.object({
  fromPath: pathField("From path"),
  toPath: pathField("To path"),
  statusCode: z.coerce.number().int().refine((value) => REDIRECT_STATUS_CODES.includes(value as RedirectStatusCode), {
    message: "Status code must be 301, 302, 307 or 308",
  }).default(301),
  isActive: z.boolean().default(true),
  notes: optionalText(500),
});

export type RedirectCreateInput = z.infer<typeof redirectCreateSchema>;

export const redirectUpdateSchema = z
  .object({
    fromPath: pathField("From path").optional(),
    toPath: pathField("To path").optional(),
    statusCode: z.coerce
      .number()
      .int()
      .refine((value) => REDIRECT_STATUS_CODES.includes(value as RedirectStatusCode), {
        message: "Status code must be 301, 302, 307 or 308",
      })
      .optional(),
    isActive: z.boolean().optional(),
    notes: optionalText(500),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

/** Normalises a path for matching: leading slash, no trailing slash, no query. */
export function normalizePath(value: string): string {
  const withoutQuery = value.split(/[?#]/, 1)[0] ?? "/";
  const withLeading = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  const trimmed = withLeading.replace(/\/+$/, "");
  return trimmed.length === 0 ? "/" : trimmed;
}

export const RESERVED_REDIRECT_PREFIXES = ["/admin", "/api", "/login", "/thank-you"] as const;

export function isReservedRedirectPath(path: string): boolean {
  const normalized = normalizePath(path);
  return RESERVED_REDIRECT_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}
