"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { formBoolean, formOptional, formString, withMessage } from "@/features/admin/action-utils";
import { requireAdminUser } from "@/features/auth/session.server";

import { locationCreateSchema, locationUpdateSchema } from "./location.schema";
import {
  approveLocation,
  archiveLocation,
  createLocation,
  publishLocation,
  submitLocationForReview,
  unpublishLocation,
  updateLocation,
} from "./location.service";

const BASE = "/admin/content/locations";

function fail(message: string): never {
  redirect(withMessage(BASE, "error", message));
}

function done(message: string): never {
  revalidatePath(BASE);
  revalidatePath("/locations", "layout");
  revalidatePath("/sitemap.xml");
  redirect(withMessage(BASE, "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

function locationInput(formData: FormData) {
  return {
    state: formString(formData, "state"),
    city: formString(formData, "city"),
    serviceArea: formOptional(formData, "serviceArea"),
    serviceAvailable: formBoolean(formData, "serviceAvailable"),
    pageTitle: formOptional(formData, "pageTitle"),
    h1: formOptional(formData, "h1"),
    description: formString(formData, "description"),
    contentMarkdown: formString(formData, "contentMarkdown"),
    isPhysicalClinic: formBoolean(formData, "isPhysicalClinic"),
    clinicName: formOptional(formData, "clinicName"),
    clinicAddress: formOptional(formData, "clinicAddress"),
    clinicPhone: formOptional(formData, "clinicPhone"),
    clinicMapUrl: formOptional(formData, "clinicMapUrl"),
    seoTitle: formOptional(formData, "seoTitle"),
    seoDescription: formOptional(formData, "seoDescription"),
  };
}

export async function createLocationAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const parsed = locationCreateSchema.safeParse(locationInput(formData));
  if (!parsed.success) fail(firstIssue(parsed.error));
  try {
    const location = await createLocation(principal, parsed.data);
    revalidatePath(BASE);
    redirect(withMessage(`${BASE}/${location.id}`, "notice", "Location draft created"));
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not create the location");
  }
}

export async function updateLocationAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const locationId = formString(formData, "locationId");
  if (!locationId) fail("Location is required");
  const parsed = locationUpdateSchema.safeParse(locationInput(formData));
  if (!parsed.success) fail(firstIssue(parsed.error));
  try {
    await updateLocation(principal, locationId, parsed.data);
    revalidatePath(`${BASE}/${locationId}`);
    done("Location saved");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not save the location");
  }
}

export async function submitLocationAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const locationId = formString(formData, "locationId");
  if (!locationId) fail("Location is required");
  try {
    await submitLocationForReview(principal, locationId);
    revalidatePath(`${BASE}/${locationId}`);
    done("Location submitted for review");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not submit the location");
  }
}

export async function approveLocationAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const locationId = formString(formData, "locationId");
  if (!locationId) fail("Location is required");
  try {
    await approveLocation(principal, locationId);
    revalidatePath(`${BASE}/${locationId}`);
    done("Review recorded and location approved");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not approve the location");
  }
}

export async function publishLocationAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const locationId = formString(formData, "locationId");
  if (!locationId) fail("Location is required");
  try {
    const location = await publishLocation(principal, locationId);
    revalidatePath(`${BASE}/${locationId}`);
    revalidatePath(`/locations/${location.stateSlug}/${location.citySlug}`);
    done("Location published");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not publish the location");
  }
}

export async function unpublishLocationAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const locationId = formString(formData, "locationId");
  if (!locationId) fail("Location is required");
  try {
    await unpublishLocation(principal, locationId);
    revalidatePath(`${BASE}/${locationId}`);
    done("Location unpublished");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not unpublish the location");
  }
}

export async function archiveLocationAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const locationId = formString(formData, "locationId");
  if (!locationId) fail("Location is required");
  try {
    await archiveLocation(principal, locationId);
    revalidatePath(`${BASE}/${locationId}`);
    done("Location archived");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not archive the location");
  }
}
