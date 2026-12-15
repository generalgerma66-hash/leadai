import { z } from "zod";

import { normalizeIndianMobile } from "@/lib/utils/phone";

/**
 * Public callback submission schema.
 *
 * Name, mobile and explicit consent are the only required fields. There is no
 * OTP, password or email requirement. `submissionId` is a client-generated UUID
 * used for idempotency. `honeypot` and `elapsedMs` are anti-spam signals.
 */

function cleanName(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));
}

export const leadSubmissionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name")
    .max(80, "Name is too long")
    .transform(cleanName)
    .pipe(z.string().min(2, "Please enter your name").max(80, "Name is too long")),
  mobile: z
    .string()
    .trim()
    .min(1, "Please enter your mobile number")
    .refine((value) => normalizeIndianMobile(value) !== null, {
      message: "Enter a valid 10-digit Indian mobile number",
    })
    .transform((value) => normalizeIndianMobile(value) as string),
  consent: z.literal(true, { message: "Please accept the consent notice" }),
  message: optionalText(500),
  city: optionalText(80),
  state: optionalText(80),
  landingPage: z.string().max(300).optional().default("/"),
  referrer: optionalText(300),
  submissionId: z.uuid("A valid submission id is required"),
  honeypot: z.string().max(200).optional().default(""),
  elapsedMs: z.coerce.number().int().nonnegative().optional(),
  turnstileToken: z.string().max(4000).optional(),
  utmSource: optionalText(100),
  utmMedium: optionalText(100),
  utmCampaign: optionalText(100),
  utmTerm: optionalText(100),
  utmContent: optionalText(100),
});

export type LeadSubmissionInput = z.infer<typeof leadSubmissionSchema>;

/** Browser-side form fields (consent starts unchecked). */
export const leadFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Please enter your name")
    .max(80, "Name is too long"),
  mobile: z
    .string()
    .trim()
    .min(1, "Please enter your mobile number")
    .refine((value) => normalizeIndianMobile(value) !== null, {
      message: "Enter a valid 10-digit Indian mobile number",
    }),
  consent: z.boolean().refine((value) => value === true, {
    message: "Please accept the consent notice",
  }),
  message: z.string().max(500).optional(),
  city: z.string().max(80).optional(),
});

export type LeadFormValues = z.infer<typeof leadFormSchema>;

export const MIN_FORM_COMPLETION_MS = 1_200;
