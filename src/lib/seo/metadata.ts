import type { Metadata } from "next";

import { getPublicSiteUrl, isSearchIndexingEnabled } from "@/config/env";
import { siteConfig } from "@/config/site";

export function getSiteUrl(): string {
  return getPublicSiteUrl();
}

export function isIndexingAllowed(): boolean {
  return isSearchIndexingEnabled();
}

export function absoluteUrl(path = "/"): string {
  return new URL(path, `${getSiteUrl()}/`).toString();
}

export interface PageMetadataInput {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noindex?: boolean;
}

/**
 * Builds consistent page metadata with canonical + Open Graph. Indexing is
 * gated by NEXT_PUBLIC_ALLOW_INDEXING so previews never get indexed.
 */
export function buildMetadata({
  title,
  description,
  path,
  keywords,
  noindex = false,
}: PageMetadataInput): Metadata {
  const url = absoluteUrl(path);
  const index = isIndexingAllowed() && !noindex;

  return {
    title,
    description,
    ...(keywords ? { keywords } : {}),
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    robots: index
      ? { index: true, follow: true }
      : { index: false, follow: false, nocache: true },
  };
}
