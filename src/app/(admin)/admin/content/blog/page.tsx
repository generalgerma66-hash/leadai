import type { Metadata } from "next";
import Link from "next/link";
import { FileText } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { ContentStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { flattenSearchParams } from "@/features/admin/search-params";
import { requirePagePermission } from "@/features/auth/session.server";
import { generateBlankDraftAction } from "@/features/blog/blog.actions";
import { BLOG_STATUSES, BLOG_STATUS_LABELS } from "@/features/blog/blog.schema";
import { listBlogPosts } from "@/features/blog/blog.service";
import { can } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Blog",
};

export default async function BlogAdminPage(props: PageProps<"/admin/content/blog">) {
  const user = await requirePagePermission("blog:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);
  const posts = await listBlogPosts(user, { status: flat.status, q: flat.q });
  const canWrite = can(user, "blog:write");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Blog"
        description="Draft, review and publish articles. Nothing goes live until a reviewer approves it."
        actions={
          <div className="flex gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/seo/keywords">Keyword inventory</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/seo">SEO overview</Link>
            </Button>
          </div>
        }
      />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4 shadow-sm">
        <div className="w-56 space-y-1.5">
          <Label htmlFor="blog-search">Search</Label>
          <Input id="blog-search" name="q" defaultValue={flat.q ?? ""} placeholder="Title, slug or category" />
        </div>
        <div className="w-44 space-y-1.5">
          <Label htmlFor="blog-status">Status</Label>
          <Select id="blog-status" name="status" defaultValue={flat.status ?? ""}>
            <option value="">All statuses</option>
            {BLOG_STATUSES.map((status) => (
              <option key={status} value={status}>
                {BLOG_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" size="sm">
          Filter
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link href="/admin/content/blog">Reset</Link>
        </Button>
      </form>

      {canWrite ? (
        <form action={generateBlankDraftAction}>
          <SubmitButton size="sm" variant="outline" pendingLabel="Creating...">
            New blank draft
          </SubmitButton>
        </form>
      ) : null}

      <Card className="overflow-hidden">
        {posts.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<FileText aria-hidden className="size-4" />}
              title="No posts found"
              description="Create a draft or adjust the filters."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Post</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Review</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="pr-5 text-right">Open</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {posts.map((post) => (
                <TableRow key={post.id}>
                  <TableCell className="max-w-80 pl-5">
                    <Link href={`/admin/content/blog/${post.id}`} className="font-medium hover:underline">
                      {post.title}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">/blog/{post.slug}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{post.category}</TableCell>
                  <TableCell>
                    <ContentStatusBadge status={post.status} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {post.reviewRequired ? (
                      post.reviewedAt ? (
                        <span>Reviewed {formatDate(post.reviewedAt)}</span>
                      ) : (
                        <span className="text-amber-700">Needs professional review</span>
                      )
                    ) : (
                      "Editorial"
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{formatDate(post.updatedAt)}</TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button asChild size="sm" variant="ghost">
                      <Link href={`/admin/content/blog/${post.id}`}>Open</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <p className="text-xs text-muted-foreground">
        Health-adjacent posts need a recorded professional review before publishing.
        Publishing also requires the publish permission.
      </p>
    </div>
  );
}
