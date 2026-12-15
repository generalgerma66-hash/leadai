import { permanentRedirect } from "next/navigation";

export const instant = false;

/**
 * Legacy location route. Location pages now live under the canonical
 * `/hearing-aids-in/[state]/[city]` path, so old links permanently redirect.
 */
export default async function LegacyLocationPage({
  params,
}: {
  params: Promise<{ state: string; city: string }>;
}) {
  const { state, city } = await params;
  permanentRedirect(`/hearing-aids-in/${state}/${city}`);
}
