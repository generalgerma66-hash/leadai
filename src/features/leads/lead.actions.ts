"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminUser } from "@/features/auth/session.server";
import { createFollowup } from "@/features/followups/followup.service";
import { followupCreateSchema } from "@/features/followups/followup.schema";
import {
  formOptional,
  formString,
  safeRedirectTo,
  withMessage,
} from "@/features/admin/action-utils";

import { deleteLeadForPrivacy } from "@/features/privacy/privacy.service";
import {
  leadActivityCreateSchema,
  leadPatchSchema,
} from "./lead-admin.schema";
import { addLeadActivity, updateLead } from "./lead-admin.service";

function fail(path: string, message: string): never {
  redirect(withMessage(path, "error", message));
}

function done(path: string, message: string): never {
  revalidatePath("/admin");
  revalidatePath("/admin/leads");
  revalidatePath("/admin/pipeline");
  revalidatePath("/admin/follow-ups");
  redirect(withMessage(path, "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

export async function assignLeadAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), `/admin/leads/${leadId}`);

  const parsed = leadPatchSchema.safeParse({
    assignedTo: formString(formData, "assignedTo"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await updateLead(principal, leadId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not assign the lead");
  }
  done(path, "Salesperson assigned");
}

export async function updateLeadStatusAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), `/admin/leads/${leadId}`);
  const status = formString(formData, "status");

  const parsed = leadPatchSchema.safeParse({
    status,
    lostReason: formOptional(formData, "lostReason"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await updateLead(principal, leadId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not update the lead");
  }
  done(path, "Lead status updated");
}

export async function updateLeadDetailsAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), `/admin/leads/${leadId}`);

  const parsed = leadPatchSchema.safeParse({
    customerName: formOptional(formData, "customerName"),
    mobileNumber: formOptional(formData, "mobileNumber") ?? undefined,
    city: formOptional(formData, "city"),
    state: formOptional(formData, "state"),
    productInterest: formOptional(formData, "productInterest"),
    message: formOptional(formData, "message"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await updateLead(principal, leadId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not update the lead");
  }
  done(path, "Lead details saved");
}

export async function addLeadNoteAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), `/admin/leads/${leadId}`);

  const parsed = leadActivityCreateSchema.safeParse({
    activityType: "note",
    direction: "internal",
    description: formString(formData, "description"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await addLeadActivity(principal, leadId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not add the note");
  }
  done(path, "Note added");
}

export async function recordLeadCallAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), `/admin/leads/${leadId}`);

  const parsed = leadActivityCreateSchema.safeParse({
    activityType: "call",
    direction: "outbound",
    channel: "phone",
    outcome: formOptional(formData, "outcome"),
    description: formString(formData, "description"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await addLeadActivity(principal, leadId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not record the call");
  }
  done(path, "Call activity recorded");
}

export async function withdrawConsentAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), `/admin/leads/${leadId}`);

  const parsed = leadPatchSchema.safeParse({ withdrawConsent: true });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await updateLead(principal, leadId, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not withdraw consent");
  }
  done(path, "Consent withdrawn; the lead is now marked do-not-contact");
}

export async function deleteLeadForPrivacyAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  if (!leadId) fail("/admin/leads", "Lead is required");
  try {
    await deleteLeadForPrivacy(principal, leadId);
  } catch (error) {
    fail(`/admin/leads/${leadId}`, error instanceof Error ? error.message : "Could not delete the enquiry");
  }
  revalidatePath("/admin");
  revalidatePath("/admin/leads");
  revalidatePath("/admin/pipeline");
  revalidatePath("/admin/follow-ups");
  redirect(withMessage("/admin/leads", "notice", "Enquiry anonymised and archived"));
}

export async function moveLeadStageAction(input: {
  leadId: string;
  status: string;
}): Promise<{ ok: boolean; error?: string }> {
  const principal = await requireAdminUser();
  const parsed = leadPatchSchema.safeParse({ status: input.status });
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error) };
  }

  try {
    await updateLead(principal, input.leadId, parsed.data);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not move the lead",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/leads");
  revalidatePath("/admin/pipeline");
  return { ok: true };
}

export async function scheduleLeadFollowupAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const leadId = formString(formData, "leadId");
  const path = safeRedirectTo(formOptional(formData, "redirectTo"), `/admin/leads/${leadId}`);

  const parsed = followupCreateSchema.safeParse({
    leadId,
    assignedTo: formOptional(formData, "assignedTo"),
    channel: formOptional(formData, "channel") ?? "call",
    priority: formOptional(formData, "priority") ?? "normal",
    dueAt: formString(formData, "dueAt"),
    notes: formOptional(formData, "notes"),
  });
  if (!parsed.success) fail(path, firstIssue(parsed.error));

  try {
    await createFollowup(principal, parsed.data);
  } catch (error) {
    fail(path, error instanceof Error ? error.message : "Could not schedule the follow-up");
  }
  done(path, "Follow-up scheduled");
}
