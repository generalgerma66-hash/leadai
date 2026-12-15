import { z } from "zod";

import { ROLES } from "@/config/permissions";
import { USER_STATUSES } from "@/types/domain";

export const USER_MANAGED_ROLES = ROLES;

export const userCreateSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(80),
  email: z.email("Enter a valid email").transform((value) => value.trim().toLowerCase()),
  mobile: z.string().trim().max(20).optional(),
  role: z.enum(ROLES),
  password: z.string().min(12, "Password must be at least 12 characters").max(200),
});

export type UserCreateInput = z.infer<typeof userCreateSchema>;

export const userUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    mobile: z.string().trim().max(20).optional(),
    role: z.enum(ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
    password: z
      .string()
      .max(200)
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined))
      .refine((value) => value === undefined || value.length >= 12, {
        message: "Password must be at least 12 characters",
      }),
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: "No changes were provided",
  });

export type UserUpdateInput = z.infer<typeof userUpdateSchema>;
