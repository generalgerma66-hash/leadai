import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { resolveRedirect } from "@/features/seo/redirects.service";

export const instant = false;

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};

/**
 * Applies active custom redirects to otherwise unmatched public paths. Known
 * routes take precedence over this catch-all. Admin/API paths are never
 * redirected here.
 */
export default async function RedirectCatchAllPage({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  const fromPath = `/${path.join("/")}`;
  const resolved = await resolveRedirect(fromPath);
  if (!resolved) notFound();

  if (resolved.statusCode === 301 || resolved.statusCode === 308) {
    permanentRedirect(resolved.toPath);
  }
  redirect(resolved.toPath);
}
