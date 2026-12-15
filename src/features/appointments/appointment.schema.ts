import { z } from "zod";

import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_TYPES,
} from "@/types/domain";

const isoDateTime = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "Invalid date and time" })
  .transform((value) => new Date(value).toISOString());

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

export const LOCATION_TYPES = ["clinic", "home", "online"] as const;

export const appointmentCreateSchema = z
  .object({
    leadId: z.string().trim().max(120).optional(),
    customerId: z.string().trim().max(120).optional(),
    appointmentDate: isoDateTime,
    appointmentType: z.enum(APPOINTMENT_TYPES),
    locationType: z.enum(LOCATION_TYPES).default("clinic"),
    location: optionalText(200),
    address: optionalText(300),
    durationMinutes: z.coerce.number().int().min(10).max(240).default(30),
    audiologistId: z.string().trim().max(120).optional(),
    status: z.enum(APPOINTMENT_STATUSES).default("scheduled"),
    notes: optionalText(1000),
  })
  .refine((value) => Boolean(value.leadId || value.customerId), {
    message: "Associate a lead or customer",
    path: ["leadId"],
  });

export type AppointmentCreateInput = z.infer<typeof appointmentCreateSchema>;

export const appointmentUpdateSchema = z
  .object({
    appointmentDate: isoDateTime.optional(),
    appointmentType: z.enum(APPOINTMENT_TYPES).optional(),
    locationType: z.enum(LOCATION_TYPES).optional(),
    location: optionalText(200),
    address: optionalText(300),
    durationMinutes: z.coerce.number().int().min(10).max(240).optional(),
    audiologistId: z.string().trim().max(120).optional(),
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    notes: optionalText(1000),
    rescheduleReason: optionalText(300),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

export type AppointmentUpdateInput = z.infer<typeof appointmentUpdateSchema>;

export const appointmentListQuerySchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  leadId: z.string().trim().max(120).optional(),
  assignedTo: z.string().trim().max(120).optional(),
});

export type AppointmentListQuery = z.infer<typeof appointmentListQuerySchema>;
