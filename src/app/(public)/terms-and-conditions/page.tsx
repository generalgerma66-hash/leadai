import TermsPage from "../terms/page";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Terms of Use",
  description:
    "The terms that apply when you use the HearLead AI website and request a callback.",
  path: "/terms-and-conditions",
});

export default function TermsAndConditionsPage() {
  return <TermsPage />;
}
