import { z } from "zod";

import { normalizeIndianMobile } from "@/lib/utils/phone";

import { LEAD_PRIORITIES, LEAD_STATUSES } from "./lead.types";

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));
}

const isoDateTime = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "Invalid date" })
  .transform((value) => new Date(value).toISOString());

const isoDate = z
  .string()
  .trim()
  .refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)), {
    message: "Use a YYYY-MM-DD date",
  });

export const leadListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(LEAD_STATUSES).optional(),
  stageKey: z.string().trim().min(1).max(60).optional(),
  priority: z.enum(LEAD_PRIORITIES).optional(),
  assignedTo: z.string().trim().max(120).optional(),
  source: z.string().trim().min(1).max(80).optional(),
  state: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  dateFrom: isoDate.optional(),
  dateTo: isoDate.optional(),
  q: z.string().trim().max(120).optional(),
});

export type LeadListQuery = z.infer<typeof leadListQuerySchema>;

export const leadPatchSchema = z
  .object({
    status: z.enum(LEAD_STATUSES).optional(),
    stageKey: z.string().trim().min(1).max(60).optional(),
    priority: z.enum(LEAD_PRIORITIES).optional(),
    assignedTo: z.string().trim().max(120).optional(),
    customerName: z.string().trim().min(2).max(80).optional(),
    mobileNumber: z
      .string()
      .trim()
      .refine((value) => normalizeIndianMobile(value) !== null, {
        message: "Enter a valid 10-digit Indian mobile number",
      })
      .transform((value) => normalizeIndianMobile(value) as string)
      .optional(),
    city: optionalText(80),
    state: optionalText(80),
    productInterest: optionalText(200),
    message: optionalText(500),
    nextFollowUpAt: isoDateTime.optional(),
    lastContactedAt: isoDateTime.optional(),
    lostReason: optionalText(200),
    withdrawConsent: z.boolean().optional().default(false),
    expectedVersion: z.coerce.number().int().nonnegative().optional(),
  })
  .refine(
    (value) =>
      value.withdrawConsent ||
      Object.entries(value).some(
        ([key, entry]) => key !== "withdrawConsent" && key !== "expectedVersion" && entry !== undefined,
      ),
    { message: "No updatable fields were provided" },
  );

export type LeadPatchInput = z.infer<typeof leadPatchSchema>;

export const leadActivityCreateSchema = z.object({
  activityType: z
    .enum(["call", "callback", "note", "email", "whatsapp", "meeting", "demo", "consultation", "other"])
    .default("note"),
  direction: z.enum(["inbound", "outbound", "internal"]).optional(),
  channel: z.enum(["phone", "email", "whatsapp", "web_form", "office", "other"]).optional(),
  outcome: optionalText(120),
  description: z.string().trim().min(1, "Description is required").max(2000),
  metadataJson: z.string().max(5000).optional(),
});

export type LeadActivityCreateInput = z.infer<typeof leadActivityCreateSchema>;
