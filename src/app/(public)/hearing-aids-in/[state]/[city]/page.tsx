import Link from "next/link";
import { notFound } from "next/navigation";

import { CallbackForm } from "@/components/public/callback-form";
import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { JsonLd } from "@/components/public/json-ld";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { getPublishedLocation } from "@/features/locations/location.service";
import { localBusinessJsonLd } from "@/lib/seo/local-business-jsonld";
import { buildMetadata } from "@/lib/seo/metadata";

export const instant = false;

interface LocationPageProps {
  params: Promise<{ state: string; city: string }>;
}

function renderContent(content: string | undefined): string[] {
  if (!content) return [];
  return content
    .split(/\n{2,}/)
    .map((block) => block.replace(/^#{1,6}\s+/gm, "").trim())
    .filter((block) => block.length > 0);
}

export async function generateMetadata({ params }: LocationPageProps) {
  const { state, city } = await params;
  const location = await getPublishedLocation(state, city);
  if (!location) {
    return buildMetadata({
      title: "Location not found",
      description: "This location page is not available.",
      path: `/hearing-aids-in/${state}/${city}`,
      noindex: true,
    });
  }
  return buildMetadata({
    title: location.seoTitle || location.pageTitle || city,
    description: location.seoDescription || location.description,
    path: `/hearing-aids-in/${state}/${city}`,
  });
}

export default async function LocationPage({ params }: LocationPageProps) {
  const { state, city } = await params;
  const location = await getPublishedLocation(state, city);
  if (!location) notFound();

  const path = `/hearing-aids-in/${state}/${city}`;
  const content = renderContent(location.contentMarkdown);
  const showClinicDetails = location.isPhysicalClinic && Boolean(location.clinicAddress && location.clinicPhone);

  const crumbs = [
    { name: "Hearing aids", path: "/hearing-aids" },
    { name: location.state, path: `/hearing-aids-in/${state}` },
    { name: location.city, path },
  ];

  const jsonLd = showClinicDetails
    ? localBusinessJsonLd({
        name: location.clinicName || location.pageTitle || location.city,
        url: path,
        description: location.description,
        address: location.clinicAddress,
        telephone: location.clinicPhone,
      })
    : undefined;

  return (
    <>
      <PageHeader
        eyebrow="Location page"
        title={location.h1 || location.pageTitle || `${location.city} service area`}
        description={location.description}
        crumbs={crumbs}
      />

      <Container className="py-12 lg:py-16">
        <SectionHeading
          eyebrow="Service information"
          title="What is recorded for this location"
          description="This page shows verified service information for this area. It is not a claim of a walk-in branch unless a verified clinic address is shown."
        />

        <div className="mt-8 space-y-6">
          {location.serviceArea ? (
            <div className="rounded-2xl border bg-card p-5">
              <h2 className="font-semibold">Service area</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{location.serviceArea}</p>
            </div>
          ) : null}
          <div className="rounded-2xl border bg-card p-5">
            <h2 className="font-semibold">Service availability</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Hearing aid guidance and fitting referrals are available for this area. Request a callback to
              confirm current options and timings.
            </p>
          </div>
          {showClinicDetails ? (
            <div className="rounded-2xl border bg-card p-5">
              <h2 className="font-semibold">Business details</h2>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {location.clinicName ? <li><strong>Clinic:</strong> {location.clinicName}</li> : null}
                {location.clinicAddress ? <li><strong>Address:</strong> {location.clinicAddress}</li> : null}
                {location.clinicPhone ? <li><strong>Phone:</strong> {location.clinicPhone}</li> : null}
                {location.clinicMapUrl ? (
                  <li>
                    <a href={location.clinicMapUrl} className="underline underline-offset-2" rel="noreferrer">
                      View the map
                    </a>
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {content.length > 0 ? (
            <div className="space-y-3 rounded-2xl border bg-muted/30 p-5 text-sm leading-relaxed text-muted-foreground">
              {content.map((block, index) => (
                <p key={index}>{block}</p>
              ))}
            </div>
          ) : null}
        </div>

        <div className="mt-10 rounded-2xl border bg-card p-6">
          <h2 className="font-semibold">Request a callback</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Share your details and we will call you during working hours.
          </p>
          <CallbackForm id={`location-${state}-${city}-callback`} compact />
        </div>

        <p className="mt-6 text-sm text-muted-foreground">
          <Link href={`/hearing-aids-in/${state}`} className="font-medium text-teal-700 hover:text-teal-800">
            See other areas in {location.state}
          </Link>
        </p>
      </Container>

      <CtaBand />
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
    </>
  );
}
