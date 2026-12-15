import type { MetadataRoute } from "next";

import { getSiteUrl, isIndexingAllowed } from "@/lib/seo/metadata";

export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();

  if (!isIndexingAllowed()) {
    return {
      rules: [{ userAgent: "*", disallow: "/" }],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/", "/login", "/thank-you"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
