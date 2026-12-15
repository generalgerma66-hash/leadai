"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminUser } from "@/features/auth/session.server";
import {
  formOptional,
  formString,
  safeRedirectTo,
  withMessage,
} from "@/features/admin/action-utils";

import { followupCreateSchema, followupUpdateSchema } from "./followup.schema";
import { createFollowup, updateFollowup } from "./followup.service";

function fail(path: string, message: string): never {
  redirect(withMessage(path, "error", message));
}

function done(path: string, message: string): never {
  revalidatePath("/admin");
  revalidatePath("/admin/follow-ups");
  revalidatePath("/admin/leads");
  redirect(withMessage(path, "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

export async function createFollowupAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), "/admin/follow-ups");

  const parsed = followupCreateSchema.safeParse({
    leadId: formString(formData, "leadId"),
    assignedTo: formOptional(formData, "assignedTo"),
    channel: formOptional(formData, "channel") ?? "call",
    priority: formOptional(formData, "priority") ?? "normal",
    dueAt: formString(formData, "dueAt"),
    notes: formOptional(formData, "notes"),
    reminderType: formOptional(formData, "reminderType"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await createFollowup(principal, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not create the follow-up");
  }
  done(path, "Follow-up created");
}

export async function completeFollowupAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const followupId = formString(formData, "followupId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), "/admin/follow-ups");

  const parsed = followupUpdateSchema.safeParse({
    status: "completed",
    outcome: formOptional(formData, "outcome"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await updateFollowup(principal, followupId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not complete the follow-up");
  }
  done(path, "Follow-up marked complete");
}

export async function rescheduleFollowupAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const followupId = formString(formData, "followupId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), "/admin/follow-ups");

  const parsed = followupUpdateSchema.safeParse({
    dueAt: formString(formData, "dueAt"),
    notes: formOptional(formData, "notes"),
    status: "pending",
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await updateFollowup(principal, followupId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not reschedule the follow-up");
  }
  done(path, "Follow-up rescheduled");
}

export async function cancelFollowupAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const followupId = formString(formData, "followupId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), "/admin/follow-ups");

  try {
    await updateFollowup(principal, followupId, { status: "cancelled" });
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not cancel the follow-up");
  }
  done(path, "Follow-up cancelled");
}
