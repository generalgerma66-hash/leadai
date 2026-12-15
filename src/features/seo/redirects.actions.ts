"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { formBoolean, formOptional, formString, withMessage } from "@/features/admin/action-utils";
import { requireAdminUser } from "@/features/auth/session.server";

import { redirectCreateSchema, redirectUpdateSchema } from "./redirect.schema";
import { archiveRedirect, createRedirect, updateRedirect } from "./redirects.service";

const BASE = "/admin/seo/redirects";

function fail(message: string): never {
  redirect(withMessage(BASE, "error", message));
}

function done(message: string): never {
  revalidatePath(BASE);
  redirect(withMessage(BASE, "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

export async function createRedirectAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const parsed = redirectCreateSchema.safeParse({
    fromPath: formString(formData, "fromPath"),
    toPath: formString(formData, "toPath"),
    statusCode: formOptional(formData, "statusCode") ?? 301,
    isActive: formBoolean(formData, "isActive"),
    notes: formOptional(formData, "notes"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));
  try {
    await createRedirect(principal, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not create the redirect");
  }
  done("Redirect created");
}

export async function updateRedirectAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const redirectId = formString(formData, "redirectId");
  if (!redirectId) fail("Redirect is required");
  const parsed = redirectUpdateSchema.safeParse({
    fromPath: formString(formData, "fromPath"),
    toPath: formString(formData, "toPath"),
    statusCode: formOptional(formData, "statusCode"),
    isActive: formBoolean(formData, "isActive"),
    notes: formOptional(formData, "notes"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));
  try {
    await updateRedirect(principal, redirectId, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the redirect");
  }
  done("Redirect updated");
}

export async function archiveRedirectAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const redirectId = formString(formData, "redirectId");
  if (!redirectId) fail("Redirect is required");
  try {
    await archiveRedirect(principal, redirectId);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not archive the redirect");
  }
  done("Redirect archived");
}
