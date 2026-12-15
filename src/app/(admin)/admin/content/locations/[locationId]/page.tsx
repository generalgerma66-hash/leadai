import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { ContentStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { requirePagePermission } from "@/features/auth/session.server";
import {
  approveLocationAction,
  archiveLocationAction,
  publishLocationAction,
  submitLocationAction,
  unpublishLocationAction,
  updateLocationAction,
} from "@/features/locations/location.actions";
import {
  evaluateLocationPublishGate,
  getLocationForAdmin,
} from "@/features/locations/location.service";
import { can } from "@/lib/auth/guards";
import { NotFoundError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Edit location",
};

export default async function LocationDetailPage(
  props: PageProps<"/admin/content/locations/[locationId]">,
) {
  const user = await requirePagePermission("locations:read");
  const { locationId } = await props.params;

  let location;
  try {
    location = await getLocationForAdmin(user, locationId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const canWrite = can(user, "locations:write");
  const canReview = can(user, "content:review");
  const canPublish = can(user, "locations:publish");
  const gate = evaluateLocationPublishGate(location);

  return (
    <div className="space-y-4">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/admin/content/locations">
            <ArrowLeft aria-hidden className="size-4" /> Back to locations
          </Link>
        </Button>
        <PageHeader
          title={`${location.city}, ${location.state}`}
          description={`/locations/${location.stateSlug}/${location.citySlug}`}
          actions={<ContentStatusBadge status={location.status} />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle>Location content</CardTitle>
            <CardDescription>
              Use unique, substantive copy for this area. Never claim a physical branch without a verified
              address and phone number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canWrite ? (
              <form action={updateLocationAction} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="locationId" value={location.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="loc-state">State</Label>
                  <Input id="loc-state" name="state" defaultValue={location.state} required maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-city">City</Label>
                  <Input id="loc-city" name="city" defaultValue={location.city} required maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-area">Service area</Label>
                  <Input id="loc-area" name="serviceArea" defaultValue={location.serviceArea ?? ""} maxLength={300} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-seo-title">SEO title</Label>
                  <Input id="loc-seo-title" name="seoTitle" defaultValue={location.seoTitle ?? ""} maxLength={70} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="loc-description">Description</Label>
                  <Textarea
                    id="loc-description"
                    name="description"
                    defaultValue={location.description}
                    required
                    className="min-h-20"
                    maxLength={500}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="loc-content">Body (Markdown)</Label>
                  <Textarea
                    id="loc-content"
                    name="contentMarkdown"
                    defaultValue={location.contentMarkdown}
                    required
                    className="min-h-72 font-mono text-xs"
                    maxLength={40_000}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-seo-description">SEO description</Label>
                  <Input
                    id="loc-seo-description"
                    name="seoDescription"
                    defaultValue={location.seoDescription ?? ""}
                    maxLength={180}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-clinic-name">Clinic name</Label>
                  <Input id="loc-clinic-name" name="clinicName" defaultValue={location.clinicName ?? ""} maxLength={200} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-clinic-address">Clinic address</Label>
                  <Input
                    id="loc-clinic-address"
                    name="clinicAddress"
                    defaultValue={location.clinicAddress ?? ""}
                    maxLength={500}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-clinic-phone">Clinic phone</Label>
                  <Input
                    id="loc-clinic-phone"
                    name="clinicPhone"
                    defaultValue={location.clinicPhone ?? ""}
                    maxLength={40}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="loc-map">Clinic map URL</Label>
                  <Input id="loc-map" name="clinicMapUrl" defaultValue={location.clinicMapUrl ?? ""} maxLength={500} />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="loc-service"
                    type="checkbox"
                    name="serviceAvailable"
                    defaultChecked={location.serviceAvailable}
                  />
                  <Label htmlFor="loc-service">Area is genuinely serviceable</Label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="loc-physical"
                    type="checkbox"
                    name="isPhysicalClinic"
                    defaultChecked={location.isPhysicalClinic}
                  />
                  <Label htmlFor="loc-physical">Has a verified physical clinic</Label>
                </div>
                <div className="sm:col-span-2">
                  <SubmitButton size="sm" pendingLabel="Saving...">
                    Save location
                  </SubmitButton>
                </div>
              </form>
            ) : (
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{location.contentMarkdown}</p>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Publish gate</CardTitle>
              <CardDescription>
                Location pages are indexed only when serviceable, substantive and professionally reviewed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {location.reviewedAt ? (
                <p className="text-xs text-muted-foreground">
                  Reviewed by {location.reviewerId ?? "a reviewer"} on {formatDateTime(location.reviewedAt)}
                </p>
              ) : (
                <p className="text-xs text-amber-700">Not yet reviewed</p>
              )}
              {gate.canPublish ? (
                <p className="text-xs text-emerald-700">Ready to publish.</p>
              ) : (
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {gate.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-col gap-2 border-t pt-3">
                {canWrite && location.status === "draft" ? (
                  <form action={submitLocationAction}>
                    <input type="hidden" name="locationId" value={location.id} />
                    <SubmitButton size="sm" className="w-full" pendingLabel="Submitting...">
                      Submit for review
                    </SubmitButton>
                  </form>
                ) : null}
                {canReview && location.status === "in_review" ? (
                  <form action={approveLocationAction}>
                    <input type="hidden" name="locationId" value={location.id} />
                    <SubmitButton size="sm" className="w-full" pendingLabel="Approving...">
                      Record review and approve
                    </SubmitButton>
                  </form>
                ) : null}
                {canPublish && location.status === "approved" ? (
                  <form action={publishLocationAction}>
                    <input type="hidden" name="locationId" value={location.id} />
                    <SubmitButton size="sm" className="w-full" pendingLabel="Publishing...">
                      Publish location
                    </SubmitButton>
                  </form>
                ) : null}
                {canPublish && location.status === "published" ? (
                  <form action={unpublishLocationAction}>
                    <input type="hidden" name="locationId" value={location.id} />
                    <SubmitButton size="sm" variant="outline" className="w-full" pendingLabel="Unpublishing...">
                      Unpublish
                    </SubmitButton>
                  </form>
                ) : null}
                {canWrite && location.status !== "archived" ? (
                  <form action={archiveLocationAction}>
                    <input type="hidden" name="locationId" value={location.id} />
                    <ConfirmSubmit
                      size="sm"
                      variant="destructive"
                      className="w-full"
                      message="Archive this location page? It will stop being public."
                      pendingLabel="Archiving..."
                    >
                      Archive
                    </ConfirmSubmit>
                  </form>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p>Words: {location.wordCount}</p>
              <p>Serviceable: {location.serviceAvailable ? "Confirmed" : "Not confirmed"}</p>
              <p>Physical clinic: {location.isPhysicalClinic ? "Yes" : "No"}</p>
              <p>Published: {location.publishedAt ? formatDateTime(location.publishedAt) : "Not published"}</p>
              <p>Updated: {formatDateTime(location.updatedAt)}</p>
              {location.status === "published" ? (
                <p>
                  <Link
                    className="font-medium text-foreground underline underline-offset-2"
                    href={`/locations/${location.stateSlug}/${location.citySlug}`}
                  >
                    View public page
                  </Link>
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
