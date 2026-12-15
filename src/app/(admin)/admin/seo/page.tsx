import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, FileText, KeyRound, MapPin } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requirePagePermission } from "@/features/auth/session.server";
import { listBlogPosts } from "@/features/blog/blog.service";
import { listKeywords } from "@/features/keywords/keyword.service";
import { listLocationsForAdmin } from "@/features/locations/location.service";
import { listRedirects } from "@/features/seo/redirects.service";

export const instant = false;

export const metadata: Metadata = {
  title: "SEO overview",
};

async function safe<T>(run: () => Promise<T>): Promise<T | undefined> {
  try {
    return await run();
  } catch {
    return undefined;
  }
}

export default async function SeoOverviewPage() {
  const user = await requirePagePermission("seo:read");

  const [keywords, blog, publishedBlog, locations, redirects] = await Promise.all([
    safe(() => listKeywords(user)),
    safe(() => listBlogPosts(user)),
    safe(() => listBlogPosts(user, { status: "published" })),
    safe(() => listLocationsForAdmin(user)),
    safe(() => listRedirects(user)),
  ]);

  const pendingReview = blog?.filter((post) => post.status === "in_review").length;
  const publishedLocations = locations?.filter((location) => location.status === "published").length;
  const keywordCount = keywords?.length;
  const redirectCount = redirects?.length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="SEO overview"
        description="Content workflow, keyword inventory and technical SEO at a glance."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/seo/keywords">Keywords</Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Keywords tracked</CardDescription>
            <CardTitle className="text-2xl">{keywordCount ?? "-"}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Volumes appear only when a documented source is recorded.
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Posts awaiting review</CardDescription>
            <CardTitle className="text-2xl">{pendingReview ?? "-"}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {publishedBlog ? `${publishedBlog.length} published` : "Blog data unavailable."}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound aria-hidden className="size-4" /> Keyword inventory
            </CardTitle>
            <CardDescription>Map one primary keyword per page and track target intent.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link href="/admin/seo/keywords">Manage keywords</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText aria-hidden className="size-4" /> Content
            </CardTitle>
            <CardDescription>
              Draft, review and publish articles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link href="/admin/content/blog">Manage blog</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin aria-hidden className="size-4" /> Location pages
            </CardTitle>
            <CardDescription>
              Only serviceable areas with unique content and a recorded review are published.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-3">
            <Button asChild size="sm">
              <Link href="/admin/content/locations">Manage locations</Link>
            </Button>
            <span className="text-xs text-muted-foreground">{publishedLocations ?? "-"} published</span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ArrowLeftRight aria-hidden className="size-4" /> Technical SEO
            </CardTitle>
            <CardDescription>Redirects are applied to unmatched public paths via the catch-all route.</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-3">
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/seo/redirects">Manage redirects</Link>
            </Button>
            <span className="text-xs text-muted-foreground">{redirectCount ?? "-"} redirects</span>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
