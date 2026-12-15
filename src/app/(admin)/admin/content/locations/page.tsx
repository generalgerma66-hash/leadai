import type { Metadata } from "next";
import Link from "next/link";
import { MapPin } from "lucide-react";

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
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { flattenSearchParams } from "@/features/admin/search-params";
import { requirePagePermission } from "@/features/auth/session.server";
import { createLocationAction } from "@/features/locations/location.actions";
import { LOCATION_STATUSES, LOCATION_STATUS_LABELS } from "@/features/locations/location.schema";
import { listLocationsForAdmin } from "@/features/locations/location.service";
import { can } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Locations",
};

export default async function LocationsAdminPage(props: PageProps<"/admin/content/locations">) {
  const user = await requirePagePermission("locations:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);
  const locations = await listLocationsForAdmin(user, {
    status: flat.status,
    q: flat.q,
    state: flat.state,
  });
  const canWrite = can(user, "locations:write");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Location pages"
        description="Publish a location page only for a genuinely serviceable area with unique content and a recorded review. Do not create doorway pages."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/seo">SEO overview</Link>
          </Button>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 shadow-sm">
        <div className="w-56 space-y-1.5">
          <Label htmlFor="loc-search">Search</Label>
          <Input id="loc-search" name="q" defaultValue={flat.q ?? ""} placeholder="State, city or title" />
        </div>
        <div className="w-40 space-y-1.5">
          <Label htmlFor="loc-state">State slug</Label>
          <Input id="loc-state" name="state" defaultValue={flat.state ?? ""} placeholder="maharashtra" />
        </div>
        <div className="w-40 space-y-1.5">
          <Label htmlFor="loc-status">Status</Label>
          <Select id="loc-status" name="status" defaultValue={flat.status ?? ""}>
            <option value="">All statuses</option>
            {LOCATION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {LOCATION_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" size="sm">
          Filter
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link href="/admin/content/locations">Reset</Link>
        </Button>
      </form>

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Add a location page</CardTitle>
            <CardDescription>
              Create a draft, then add content and submit it for review. Publishing requires a reviewer
              sign-off and service confirmation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <details>
              <summary className="cursor-pointer text-sm font-medium">Open location form</summary>
              <form action={createLocationAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-state">State</Label>
                  <Input id="loc-new-state" name="state" required maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-city">City</Label>
                  <Input id="loc-new-city" name="city" required maxLength={120} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-area">Service area</Label>
                  <Input id="loc-new-area" name="serviceArea" maxLength={300} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-seo-title">SEO title</Label>
                  <Input id="loc-new-seo-title" name="seoTitle" maxLength={70} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="loc-new-description">Description</Label>
                  <Textarea id="loc-new-description" name="description" required className="min-h-20" maxLength={500} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="loc-new-content">Body (Markdown)</Label>
                  <Textarea id="loc-new-content" name="contentMarkdown" required className="min-h-40 font-mono text-xs" maxLength={40_000} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-seo-description">SEO description</Label>
                  <Input id="loc-new-seo-description" name="seoDescription" maxLength={180} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-clinic-name">Clinic name (only if physical)</Label>
                  <Input id="loc-new-clinic-name" name="clinicName" maxLength={200} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-clinic-address">Clinic address (only if verified)</Label>
                  <Input id="loc-new-clinic-address" name="clinicAddress" maxLength={500} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="loc-new-clinic-phone">Clinic phone</Label>
                  <Input id="loc-new-clinic-phone" name="clinicPhone" maxLength={40} />
                </div>
                <div className="flex items-center gap-2">
                  <input id="loc-new-service" type="checkbox" name="serviceAvailable" />
                  <Label htmlFor="loc-new-service">Area is genuinely serviceable</Label>
                </div>
                <div className="flex items-center gap-2">
                  <input id="loc-new-clinic" type="checkbox" name="isPhysicalClinic" />
                  <Label htmlFor="loc-new-clinic">Has a verified physical clinic</Label>
                </div>
                <div className="sm:col-span-2">
                  <SubmitButton size="sm" pendingLabel="Creating...">
                    Create draft
                  </SubmitButton>
                </div>
              </form>
            </details>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {locations.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<MapPin aria-hidden className="size-4" />}
              title="No location pages found"
              description="Create a draft or adjust the filters."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Area</TableHead>
                <TableHead>Serviceable</TableHead>
                <TableHead>Review</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="pr-5 text-right">Open</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {locations.map((location) => (
                <TableRow key={location.id}>
                  <TableCell className="max-w-80 pl-5">
                    <Link href={`/admin/content/locations/${location.id}`} className="font-medium hover:underline">
                      {location.city}, {location.state}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      /locations/{location.stateSlug}/{location.citySlug}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {location.serviceAvailable ? "Yes" : "Not confirmed"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {location.reviewedAt ? formatDate(location.reviewedAt) : "Not reviewed"}
                  </TableCell>
                  <TableCell>
                    <ContentStatusBadge status={location.status} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{formatDate(location.updatedAt)}</TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/admin/content/locations/${location.id}`}>Open</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
