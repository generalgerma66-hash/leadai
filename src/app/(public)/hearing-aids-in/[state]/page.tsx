import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";

import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { PageHeader } from "@/components/public/page-header";
import { listPublishedLocations } from "@/features/locations/location.service";
import { buildMetadata } from "@/lib/seo/metadata";

export const instant = false;

interface StatePageProps {
  params: Promise<{ state: string }>;
}

export async function generateMetadata({ params }: StatePageProps) {
  const { state } = await params;
  const locations = (await listPublishedLocations()).filter((location) => location.stateSlug === state);
  if (locations.length === 0) {
    return buildMetadata({
      title: "State not found",
      description: "No service pages are available for this state yet.",
      path: `/hearing-aids-in/${state}`,
      noindex: true,
    });
  }
  return buildMetadata({
    title: `Hearing aid guidance in ${locations[0].state}`,
    description: `Find hearing aid guidance and callback options for cities in ${locations[0].state}.`,
    path: `/hearing-aids-in/${state}`,
  });
}

export default async function StatePage({ params }: StatePageProps) {
  const { state } = await params;
  const locations = (await listPublishedLocations())
    .filter((location) => location.stateSlug === state)
    .sort((a, b) => a.city.localeCompare(b.city));
  if (locations.length === 0) notFound();

  return (
    <>
      <PageHeader
        eyebrow="Location"
        title={`Hearing aid guidance in ${locations[0].state}`}
        description="Choose your city to see the service information recorded for that area. Pages are added only where the area is genuinely serviceable."
        crumbs={[
          { name: "Hearing aids", path: "/hearing-aids" },
          { name: locations[0].state, path: `/hearing-aids-in/${state}` },
        ]}
      />

      <Container className="py-12 lg:py-16">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {locations.map((location) => (
            <li key={location.id}>
              <Link
                href={`/hearing-aids-in/${location.stateSlug}/${location.citySlug}`}
                className="flex items-start gap-3 rounded-2xl border bg-card p-5 transition-colors hover:bg-muted/40"
              >
                <MapPin aria-hidden className="mt-0.5 size-4 text-teal-700" />
                <span>
                  <span className="block font-semibold">{location.city}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {location.serviceArea || "Service information for this area"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>

      <CtaBand />
    </>
  );
}
