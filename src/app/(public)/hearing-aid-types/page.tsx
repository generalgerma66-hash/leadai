import Image from "next/image";
import { AudioLines, Check, Info } from "lucide-react";

import { Container } from "@/components/public/container";
import { CtaBand } from "@/components/public/cta-band";
import { PageHeader } from "@/components/public/page-header";
import { SectionHeading } from "@/components/public/section-heading";
import { hearingAidTypes } from "@/config/content";
import { getHearingAidTypeImage } from "@/config/site-media";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Hearing aid types compared",
  description:
    "Compare behind-the-ear, receiver-in-canal, in-the-ear, in-the-canal, completely-in-canal and bone-conduction hearing aid styles.",
  path: "/hearing-aid-categories",
  keywords: [
    "hearing aid types",
    "BTE vs RIC",
    "invisible hearing aid",
    "bone conduction hearing aid",
  ],
});

export default function HearingAidTypesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Hearing aid types"
        title="Which hearing-aid style suits you?"
        description="Style affects visibility, comfort, battery size and features. Your ear shape, dexterity, hearing profile and lifestyle all matter."
        crumbs={[
          { name: "Hearing aids", path: "/hearing-aids" },
          { name: "Types", path: "/hearing-aid-categories" },
        ]}
      />

      <Container className="py-12 lg:py-16">
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm leading-relaxed text-foreground">
          <p className="flex items-start gap-2">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-teal-700" />
            <span>
              This page is general education, not a recommendation. Suitability is
              confirmed by a qualified hearing professional after an assessment.
            </span>
          </p>
        </div>

        <div className="mt-8 overflow-x-auto rounded-2xl border">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead className="bg-muted/60 text-left">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Style
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Generally considered for
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Trade-offs
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {hearingAidTypes.map((type) => (
                <tr key={type.slug} className="align-top">
                  <th scope="row" className="px-4 py-3 font-medium">
                    {type.shortName}
                  </th>
                  <td className="px-4 py-3 text-muted-foreground">{type.bestFor}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {type.considerations}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <SectionHeading
          className="mt-12"
          eyebrow="In detail"
          title="The main styles, in plain language"
        />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {hearingAidTypes.map((type) => {
            const image = getHearingAidTypeImage(type.slug);
            return (
              <article key={type.slug} className="overflow-hidden rounded-2xl border bg-card">
                <div className="aspect-[16/10] w-full overflow-hidden border-b bg-muted/30">
                  <Image
                    src={image.url}
                    alt={image.alt}
                    width={800}
                    height={500}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-6">
                  <div className="flex items-center gap-2">
                    <AudioLines aria-hidden className="size-4 text-teal-700" />
                    <h2 className="font-semibold">{type.name}</h2>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                    {type.summary}
                  </p>
                  <div className="mt-4 space-y-2 border-t pt-4 text-sm">
                    <p className="flex items-start gap-2">
                      <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-teal-700" />
                      <span>
                        <span className="font-medium">Best for: </span>
                        <span className="text-muted-foreground">{type.bestFor}</span>
                      </span>
                    </p>
                    <p className="flex items-start gap-2">
                      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-600" />
                      <span>
                        <span className="font-medium">Consider: </span>
                        <span className="text-muted-foreground">
                          {type.considerations}
                        </span>
                      </span>
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Container>

      <CtaBand
        title="Not sure which style fits your life?"
        description="A callback can help you narrow the options before you book an assessment."
      />
    </>
  );
}

