"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  formOptional,
  formString,
  withMessage,
} from "@/features/admin/action-utils";
import { requireAdminUser } from "@/features/auth/session.server";

import { keywordCreateSchema } from "./keyword.schema";
import {
  archiveKeyword,
  createKeyword,
  updateKeyword,
} from "./keyword.service";

const BASE = "/admin/seo/keywords";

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

export async function createKeywordAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const parsed = keywordCreateSchema.safeParse({
    keyword: formString(formData, "keyword"),
    intent: formOptional(formData, "intent") ?? "informational",
    location: formOptional(formData, "location"),
    state: formOptional(formData, "state"),
    topic: formOptional(formData, "topic"),
    priority: formOptional(formData, "priority") ?? 3,
    target_url: formOptional(formData, "target_url"),
    language: formOptional(formData, "language") ?? "en-IN",
    monthly_volume: formOptional(formData, "monthly_volume"),
    volume_source: formOptional(formData, "volume_source"),
    difficulty: formOptional(formData, "difficulty"),
    difficulty_source: formOptional(formData, "difficulty_source"),
    status: formOptional(formData, "status") ?? "idea",
    notes: formOptional(formData, "notes"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));
  try {
    await createKeyword(principal, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not add the keyword");
  }
  done("Keyword added to the inventory");
}

export async function updateKeywordAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const keywordId = formString(formData, "keywordId");
  if (!keywordId) fail("Keyword is required");
  try {
    await updateKeyword(principal, keywordId, {
      status: formOptional(formData, "status"),
      intent: formOptional(formData, "intent"),
      topic: formOptional(formData, "topic"),
      target_url: formOptional(formData, "target_url"),
      priority: formOptional(formData, "priority"),
      notes: formOptional(formData, "notes"),
    });
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the keyword");
  }
  done("Keyword updated");
}

export async function archiveKeywordAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const keywordId = formString(formData, "keywordId");
  if (!keywordId) fail("Keyword is required");
  try {
    await archiveKeyword(principal, keywordId);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not archive the keyword");
  }
  done("Keyword archived");
}
