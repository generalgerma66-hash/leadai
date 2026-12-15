import Link from "next/link";

import { Container } from "@/components/public/container";
import { LegalProse } from "@/components/public/legal-prose";
import { PageHeader } from "@/components/public/page-header";
import { siteConfig } from "@/config/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Terms of Use",
  description:
    "The terms that apply when you use the HearLead AI website and request a callback.",
  path: "/terms-and-conditions",
});

export default function TermsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title="Terms of Use"
        description="By using this website, you agree to these terms. Please read them before submitting an enquiry."
        crumbs={[{ name: "Terms", path: "/terms-and-conditions" }]}
      />

      <Container className="py-12">
        <LegalProse>
          <p>
            <strong>Last updated:</strong> 12 December 2026
          </p>

          <h2>1. Agreement</h2>
          <p>
            These terms govern your use of the {siteConfig.name} website operated by{" "}
            {siteConfig.legalName}. If you do not agree, please do not use the site.
          </p>

          <h2>2. What this service is</h2>
          <p>
            The website provides general information about hearing aids and lets
            you request a callback. It is not a medical service, a diagnosis, a
            prescription, or a substitute for an assessment by a qualified hearing
            professional.
          </p>

          <h2>3. Callback requests</h2>
          <ul>
            <li>
              You must provide accurate contact details and submit the form
              yourself or with permission.
            </li>
            <li>
              Submitting the form does not create a contract for goods or services
              and does not guarantee a callback within a specific time.
            </li>
            <li>
              We may decline or ignore submissions that appear automated, abusive or
              fraudulent.
            </li>
            <li>
              Any hearing aid, assessment or fitting is arranged separately and may
              be subject to the terms of the relevant clinic or professional.
            </li>
          </ul>

          <h2>4. No medical advice</h2>
          <p>
            Content on this site is for general education. Do not delay seeking
            medical advice because of something you read here. If you have sudden
            hearing loss, ear pain, discharge, dizziness or another urgent symptom,
            seek medical care promptly.
          </p>

          <h2>5. Pricing and availability</h2>
          <p>
            Price ranges are indicative and do not constitute an offer or quotation.
            Brand availability, models, features and prices vary by location,
            clinic and date, and are confirmed only after an assessment and written
            quotation.
          </p>

          <h2>6. Acceptable use</h2>
          <p>You agree not to:</p>
          <ul>
            <li>Submit false, misleading or third-party details without consent.</li>
            <li>Attempt to disrupt, probe or gain unauthorised access to the site.</li>
            <li>Scrape or copy content for commercial use without permission.</li>
            <li>Use the site for unlawful purposes.</li>
          </ul>

          <h2>7. Intellectual property</h2>
          <p>
            The site content, branding and design are owned by{" "}
            {siteConfig.legalName} or its licensors. Brand names and trademarks
            mentioned on the site belong to their respective owners and are used for
            identification only.
          </p>

          <h2>8. Third-party links</h2>
          <p>
            We may link to third-party websites. We are not responsible for their
            content, terms or privacy practices.
          </p>

          <h2>9. Disclaimer and limitation</h2>
          <p>
            The site is provided “as is”. To the extent permitted by law, we are not
            liable for indirect or consequential loss arising from your use of the
            site or reliance on general information. Nothing in these terms
            excludes liability that cannot be excluded under applicable law.
          </p>

          <h2>10. Governing law</h2>
          <p>
            These terms are governed by the laws of India. Courts in India have
            exclusive jurisdiction over disputes arising from them.
          </p>

          <h2>11. Changes</h2>
          <p>
            We may update these terms. The latest version will be posted on this
            page with a new date.
          </p>

          <h2>12. Contact</h2>
          <p>
            For questions about these terms, use the{" "}
            <Link href="/book-callback">callback form</Link>.
          </p>
        </LegalProse>
      </Container>
    </>
  );
}

