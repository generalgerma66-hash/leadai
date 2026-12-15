import Link from "next/link";

import { Container } from "@/components/public/container";
import { LegalProse } from "@/components/public/legal-prose";
import { PageHeader } from "@/components/public/page-header";
import { legalConfig, siteConfig } from "@/config/site";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Privacy Notice",
  description:
    "How HearLead AI collects, uses, stores and protects the details you submit through the callback form.",
  path: "/privacy-policy",
});

export default function PrivacyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title="Privacy Notice"
        description="This notice explains what we collect through the callback form, why we collect it, and the choices you have."
        crumbs={[{ name: "Privacy", path: "/privacy-policy" }]}
      />

      <Container className="py-12">
        <LegalProse>
          <p>
            <strong>Last updated:</strong> 12 December 2026
          </p>

          <h2>1. Who we are</h2>
          <p>
            In this notice, “we”, “us” and “our” refer to {siteConfig.name}. We provide
            information about hearing aids and let you request a callback from our
            team.
          </p>

          <h2>2. What we collect</h2>
          <p>When you submit the callback form, we collect:</p>
          <ul>
            <li>
              <strong>Contact details:</strong> your name and Indian mobile number.
            </li>
            <li>
              <strong>Optional details:</strong> the city and message you choose to
              provide.
            </li>
            <li>
              <strong>Consent record:</strong> the consent text version you
              accepted, the time of consent, and the page you submitted from.
            </li>
            <li>
              <strong>Technical data:</strong> a hashed form of your IP address,
              your browser user-agent, the referring page, UTM campaign parameters,
              and a request identifier used for troubleshooting and abuse
              prevention.
            </li>
          </ul>
          <p>
            We do not ask for an OTP, passwords, card details or payment
            information on the callback form.
          </p>

          <h2>3. Why we use it</h2>
          <ul>
            <li>To contact you about your enquiry and answer your questions.</li>
            <li>To keep a record that you consented to being contacted.</li>
            <li>
              To prevent spam, duplicate submissions and abuse of the service.
            </li>
            <li>To understand which pages and campaigns generate enquiries.</li>
          </ul>
          <p>
            We rely on your consent for the callback. You can withdraw consent at
            any time, and we will stop contacting you about that enquiry.
          </p>

          <h2>4. Who we share it with</h2>
          <p>
            We use service providers to run the platform. They process data on our
            instructions and are not permitted to sell it:
          </p>
          <ul>
            <li>
              <strong>Google Sheets</strong> for the enquiry record, using a
              restricted service account.
            </li>
            <li>
              <strong>Tigris</strong> (S3-compatible object storage) for media and
              files used by the platform.
            </li>
            <li>
              <strong>Google services</strong>, where configured, for aggregate
              website measurement and search-performance reporting. These
              integrations report sessions and search totals; they are not used
              to identify you individually from your enquiry.
            </li>
            <li>
              <strong>An email provider</strong>, where configured, to send internal
              notifications about new enquiries and staff password-reset links.
            </li>
            <li>
              <strong>Cloudflare Turnstile</strong>, where enabled, to check that a
              submission is not automated.
            </li>
          </ul>
          <p>
            We may also disclose information if required by law or to protect our
            legal rights. We do not sell personal data.
          </p>

          <h2>5. Cookies and similar technologies</h2>
          <p>
            The public website does not set advertising cookies. The admin area
            uses an essential, HttpOnly session cookie for staff sign-in. Where
            aggregate analytics integrations are enabled, they are accessed from
            our server and report totals rather than setting a public advertising
            profile. If browser analytics tags are added later, we will update
            this notice and seek consent where required.
          </p>

          <h2>6. How long we keep it</h2>
          <p>
            We keep enquiry records only for as long as needed for the callback,
            follow-up and our legal record-keeping. As a working rule, unconverted
            enquiry contact details are reviewed after 24 months without activity
            and then anonymised unless a longer period is required by law or an
            ongoing service relationship. Customer purchase/invoice records are
            retained for the period required for tax and company records.
            Idempotency keys used to block duplicate submissions are kept for
            about seven days. Consent evidence and security audit records are
            kept for a limited period after the relevant enquiry closes so we can
            demonstrate compliance, then minimised or deleted. Backups rotate on
            a rolling cycle.
          </p>
          <p>
            India&apos;s Digital Personal Data Protection Act, 2023 commenced in
            phases: definitions and Data Protection Board provisions from 13
            November 2025, Consent Manager registration provisions from 13
            November 2026, and the main duties, rights and penalties from 13 May
            2027 under notification G.S.R. 843(E). We design our consent,
            security, retention and rights processes ahead of the main phase, and
            other applicable laws (including information-technology and breach
            reporting directions) may apply in the meantime. This notice is
            operational information, not legal advice.
          </p>

          <h2>7. Security</h2>
          <p>
            Access to enquiry data is restricted by role. Data is encrypted in
            transit, service credentials are held server-side, and IP addresses are
            stored only as a salted hash for abuse prevention. No system is
            completely secure, but we take these measures seriously.
          </p>

          <h2>8. International processing</h2>
          <p>
            Our service providers may store or process data outside India. Where
            that happens, we rely on the providers’ contractual and security
            safeguards.
          </p>

          <h2>9. Your choices</h2>
          <ul>
            <li>Ask us what personal data we hold about you.</li>
            <li>Ask us to correct inaccurate details.</li>
            <li>Withdraw consent to be contacted.</li>
            <li>Ask us to delete your enquiry, subject to legal obligations.</li>
          </ul>
          <p>
            To make a request, tell the person who calls you, or use the{" "}
            <Link href="/book-callback">callback form</Link> and clearly mention
            “privacy access request”, “privacy correction request” or “privacy
            deletion request” in the message box. Authorised privacy staff verify
            the request, locate the enquiry, provide or correct the record, or
            anonymise contact details and stop further contact. A minimal audit
            record is retained so we can evidence how the request was handled.
            {legalConfig.contactEmail ? (
              <>
                You can also email{" "}
                <a href={`mailto:${legalConfig.contactEmail}`}>
                  {legalConfig.contactEmail}
                </a>
                .
              </>
            ) : null}
          </p>

          <h2>10. Children</h2>
          <p>
            The callback service is intended for adults. If you are under 18,
            please ask a parent or guardian to contact us. Hearing concerns in
            children should be assessed by a qualified professional.
          </p>

          <h2>11. Changes</h2>
          <p>
            We may update this notice from time to time. When we change how we use
            consent, we will publish a new consent version and record it with new
            submissions.
          </p>

          <h2>12. Contact</h2>
          <p>
            For privacy questions, contact {siteConfig.name} through the{" "}
            <Link href="/book-callback">callback form</Link>
            {legalConfig.contactEmail ? (
              <>
                {" "}
                or email{" "}
                <a href={`mailto:${legalConfig.contactEmail}`}>
                  {legalConfig.contactEmail}
                </a>
              </>
            ) : null}
            .
          </p>
        </LegalProse>
      </Container>
    </>
  );
}

