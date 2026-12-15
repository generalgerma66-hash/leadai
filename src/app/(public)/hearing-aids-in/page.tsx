import Link from "next/link";

import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { PageHeader } from "@/components/public/page-header";
import { listPublishedLocations } from "@/features/locations/location.service";
import { buildMetadata } from "@/lib/seo/metadata";

export const instant = false;

export const metadata = buildMetadata({
  title: "Hearing aid guidance by location",
  description:
    "Browse areas where HearLead AI provides hearing aid guidance and callback support. Pages are added only for genuinely serviceable locations.",
  path: "/hearing-aids-in",
});

export default async function LocationsIndexPage() {
  const locations = await listPublishedLocations();
  const byState = new Map<string, { state: string; stateSlug: string; cities: typeof locations }>();
  for (const location of locations) {
    const existing = byState.get(location.stateSlug);
    if (existing) {
      existing.cities.push(location);
    } else {
      byState.set(location.stateSlug, {
        state: location.state,
        stateSlug: location.stateSlug,
        cities: [location],
      });
    }
  }
  const states = [...byState.values()].sort((a, b) => a.state.localeCompare(b.state));

  return (
    <>
      <PageHeader
        eyebrow="Locations"
        title="Hearing aid guidance by location"
        description="Choose your state and city to see the service information recorded for that area."
        crumbs={[{ name: "Locations", path: "/hearing-aids-in" }]}
      />

      <Container className="py-12 lg:py-16">
        {states.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No location pages are published yet. Request a callback and we will confirm options near you.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {states.map((state) => (
              <div key={state.stateSlug} className="rounded-2xl border bg-card p-5">
                <h2 className="font-semibold">
                  <Link href={`/hearing-aids-in/${state.stateSlug}`} className="hover:underline">
                    {state.state}
                  </Link>
                </h2>
                <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                  {state.cities
                    .sort((a, b) => a.city.localeCompare(b.city))
                    .map((city) => (
                      <li key={city.id}>
                        <Link
                          href={`/hearing-aids-in/${city.stateSlug}/${city.citySlug}`}
                          className="hover:underline"
                        >
                          {city.city}
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Container>

      <CtaBand />
    </>
  );
}
