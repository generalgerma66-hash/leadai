import AboutPage from "../about/page";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "About HearLead AI",
  description:
    "Why HearLead AI exists, the principles we work by, and how we handle hearing-aid information and callback requests.",
  path: "/about-us",
});

export default function AboutUsPage() {
  return <AboutPage />;
}
