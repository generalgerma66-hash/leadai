import Link from "next/link";

import { Container } from "@/components/public/container";
import { LegalProse } from "@/components/public/legal-prose";
import { PageHeader } from "@/components/public/page-header";
import { siteConfig } from "@/config/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Disclaimer",
  description:
    "Important limits on the information, price guidance, brand references and callback service provided by HearLead AI.",
  path: "/disclaimer",
});

export default function DisclaimerPage() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title="Disclaimer"
        description="Please read these limits before relying on anything on this site."
        crumbs={[{ name: "Disclaimer", path: "/disclaimer" }]}
      />

      <Container className="py-12">
        <LegalProse>
          <p>
            <strong>Last updated:</strong> 12 December 2026
          </p>

          <h2>General information, not medical advice</h2>
          <p>
            The content on this website is general information about hearing aids
            and hearing care. It is not medical advice, diagnosis or treatment, and
            it does not create a professional relationship. Always consult a
            qualified doctor or hearing professional about your individual
            situation.
          </p>

          <h2>Urgent symptoms</h2>
          <p>
            Seek prompt medical attention for sudden hearing loss, ear pain,
            discharge, dizziness, facial weakness, or hearing loss after an injury.
            Do not rely on this website for urgent care.
          </p>

          <h2>Brands and trademarks</h2>
          <p>
            Brand names mentioned on this site are trademarks of their respective
            owners. References are for identification and comparison only.{" "}
            {siteConfig.name} is not affiliated with, endorsed by, or an authorised
            dealer for every brand mentioned. Availability varies by location.
          </p>

          <h2>Pricing</h2>
          <p>
            Price ranges are indicative guidance, not quotations. Actual prices
            depend on the device, features, clinic, city, fitting, warranty and
            taxes, and should be confirmed in writing.
          </p>

          <h2>No guaranteed outcome</h2>
          <p>
            Hearing aid suitability and outcomes vary. No website or callback can
            promise a particular result. A qualified professional must assess your
            hearing before a device is prescribed or fitted.
          </p>

          <h2>External links</h2>
          <p>
            Links to third-party sites are provided for convenience. We do not
            control and are not responsible for their content or practices.
          </p>

          <h2>Contact</h2>
          <p>
            Questions about this disclaimer can be raised through the{" "}
            <Link href="/book-callback">callback form</Link>.
          </p>
        </LegalProse>
      </Container>
    </>
  );
}
