import { z } from "zod";

const isoDateTime = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "Invalid date and time" })
  .transform((value) => new Date(value).toISOString());

const optionalText = (max: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" ? (value.trim().length > 0 ? value.trim() : undefined) : value,
    z.string().max(max).optional(),
  );

export const FOLLOWUP_CHANNEL_VALUES = [
  "call",
  "phone",
  "whatsapp",
  "email",
  "sms",
  "in_person",
] as const;

export const FOLLOWUP_PRIORITY_VALUES = ["low", "normal", "high", "urgent"] as const;

export const followupCreateSchema = z.object({
  leadId: z.string().trim().min(1).max(120),
  assignedTo: z.string().trim().max(120).optional(),
  channel: z.enum(FOLLOWUP_CHANNEL_VALUES).default("call"),
  priority: z.enum(FOLLOWUP_PRIORITY_VALUES).default("normal"),
  dueAt: isoDateTime,
  notes: optionalText(1000),
  reminderType: z.string().trim().max(60).optional(),
});

export type FollowupCreateInput = z.infer<typeof followupCreateSchema>;

export const followupUpdateSchema = z
  .object({
    status: z.enum(["pending", "completed", "missed", "cancelled"]).optional(),
    dueAt: isoDateTime.optional(),
    assignedTo: z.string().trim().max(120).optional(),
    notes: optionalText(1000),
    outcome: optionalText(300),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

export type FollowupUpdateInput = z.infer<typeof followupUpdateSchema>;

export const followupListQuerySchema = z.object({
  tab: z.enum(["all", "overdue", "today", "upcoming", "completed"]).default("all"),
  assignedTo: z.string().trim().max(120).optional(),
  leadId: z.string().trim().max(120).optional(),
  status: z.enum(["pending", "completed", "missed", "cancelled"]).optional(),
});

export type FollowupListQuery = z.infer<typeof followupListQuerySchema>;
