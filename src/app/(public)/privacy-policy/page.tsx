import PrivacyPage from "../privacy/page";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Privacy Notice",
  description:
    "How HearLead AI collects, uses, stores and protects the details you submit through the callback form.",
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return <PrivacyPage />;
}
