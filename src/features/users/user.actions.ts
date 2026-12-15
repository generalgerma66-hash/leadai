"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminUser } from "@/features/auth/session.server";
import {
  formOptional,
  formString,
  withMessage,
} from "@/features/admin/action-utils";

import { userCreateSchema, userUpdateSchema } from "./user.schema";
import { createUser, updateUser } from "./user.service";

function fail(message: string): never {
  redirect(withMessage("/admin/users", "error", message));
}

function done(message: string): never {
  revalidatePath("/admin/users");
  redirect(withMessage("/admin/users", "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

export async function createUserAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const parsed = userCreateSchema.safeParse({
    name: formString(formData, "name"),
    email: formString(formData, "email"),
    mobile: formOptional(formData, "mobile"),
    role: formString(formData, "role"),
    password: formString(formData, "password"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));

  try {
    await createUser(principal, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not create the user");
  }
  done("User created");
}

export async function updateUserAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const userId = formString(formData, "userId");

  const parsed = userUpdateSchema.safeParse({
    name: formOptional(formData, "name"),
    mobile: formOptional(formData, "mobile"),
    role: formOptional(formData, "role"),
    status: formOptional(formData, "status"),
    password: formOptional(formData, "password"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));

  try {
    await updateUser(principal, userId, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the user");
  }
  done("User updated");
}
