import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { ContentStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { requirePagePermission } from "@/features/auth/session.server";
import {
  approveBlogPostAction,
  archiveBlogPostAction,
  publishBlogPostAction,
  requestBlogChangesAction,
  submitBlogPostAction,
  unpublishBlogPostAction,
  updateBlogPostAction,
} from "@/features/blog/blog.actions";
import { evaluatePublishGate, getBlogPost } from "@/features/blog/blog.service";
import { can } from "@/lib/auth/guards";
import { NotFoundError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Edit post",
};

export default async function BlogPostPage(props: PageProps<"/admin/content/blog/[postId]">) {
  const user = await requirePagePermission("blog:read");
  const { postId } = await props.params;

  let post;
  try {
    post = await getBlogPost(user, postId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const canWrite = can(user, "blog:write");
  const canReview = can(user, "content:review");
  const canPublish = can(user, "blog:publish");
  const gate = evaluatePublishGate(post);

  return (
    <div className="space-y-4">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/admin/content/blog">
            <ArrowLeft aria-hidden className="size-4" /> Back to blog
          </Link>
        </Button>
        <PageHeader
          title={post.title}
          description={`/blog/${post.slug}`}
          actions={<ContentStatusBadge status={post.status} />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle>Article</CardTitle>
            <CardDescription>
              Content is saved as a draft. Submitting for review and publishing are separate steps.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canWrite ? (
              <form action={updateBlogPostAction} className="grid gap-3">
                <input type="hidden" name="postId" value={post.id} />
                <div className="space-y-1.5">
                  <Label htmlFor="post-title">Title</Label>
                  <Input id="post-title" name="title" defaultValue={post.title} required minLength={5} maxLength={200} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="post-slug">Slug</Label>
                  <Input id="post-slug" name="slug" defaultValue={post.slug} required maxLength={200} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="post-excerpt">Excerpt</Label>
                  <Textarea id="post-excerpt" name="excerpt" defaultValue={post.excerpt} required className="min-h-20" maxLength={500} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="post-content">Body (Markdown)</Label>
                  <Textarea
                    id="post-content"
                    name="contentMarkdown"
                    defaultValue={post.contentMarkdown}
                    required
                    className="min-h-96 font-mono text-xs"
                    maxLength={60_000}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="post-category">Category</Label>
                    <Input id="post-category" name="category" defaultValue={post.category} required maxLength={80} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="post-author">Author</Label>
                    <Input id="post-author" name="author" defaultValue={post.author ?? ""} required maxLength={120} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="post-meta-title">Meta title</Label>
                    <Input id="post-meta-title" name="metaTitle" defaultValue={post.metaTitle} required maxLength={70} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="post-meta-description">Meta description</Label>
                    <Textarea
                      id="post-meta-description"
                      name="metaDescription"
                      defaultValue={post.metaDescription}
                      required
                      className="min-h-20"
                      maxLength={180}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="post-canonical">Canonical path</Label>
                    <Input id="post-canonical" name="canonicalUrl" defaultValue={post.canonicalUrl ?? ""} maxLength={300} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="post-tags">Tags (comma separated)</Label>
                    <Input id="post-tags" name="tags" defaultValue={post.tags.join(", ")} maxLength={400} />
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3">
                  <input id="post-noindex" type="checkbox" name="noindex" defaultChecked={post.noindex} className="mt-0.5" />
                  <div>
                    <Label htmlFor="post-noindex">Exclude from search</Label>
                    <p className="text-xs text-muted-foreground">Noindex keeps the post out of search and the sitemap.</p>
                  </div>
                </div>
                <div>
                  <SubmitButton size="sm" pendingLabel="Saving...">
                    Save draft
                  </SubmitButton>
                </div>
              </form>
            ) : (
              <div className="space-y-3 text-sm">
                <p className="whitespace-pre-wrap leading-relaxed">{post.contentMarkdown}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Workflow</CardTitle>
              <CardDescription>
                {post.reviewRequired || post.aiAssisted
                  ? "This post needs a recorded professional review before publishing."
                  : "Editorial review is still required before publishing."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>
                Status: <ContentStatusBadge status={post.status} />
              </p>
              {post.reviewedAt ? (
                <p className="text-xs text-muted-foreground">
                  Reviewed by {post.reviewer ?? "a reviewer"} on {formatDateTime(post.reviewedAt)}
                </p>
              ) : null}
              {gate.reasons.length > 0 ? (
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  {gate.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              ) : null}

              <div className="flex flex-col gap-2 border-t pt-3">
                {canWrite && post.status === "draft" ? (
                  <form action={submitBlogPostAction}>
                    <input type="hidden" name="postId" value={post.id} />
                    <SubmitButton size="sm" className="w-full" pendingLabel="Submitting...">
                      Submit for review
                    </SubmitButton>
                  </form>
                ) : null}
                {canReview && post.status === "in_review" ? (
                  <>
                    <form action={approveBlogPostAction}>
                      <input type="hidden" name="postId" value={post.id} />
                      <SubmitButton size="sm" className="w-full" pendingLabel="Approving...">
                        Record review and approve
                      </SubmitButton>
                    </form>
                    <form action={requestBlogChangesAction}>
                      <input type="hidden" name="postId" value={post.id} />
                      <SubmitButton size="sm" variant="outline" className="w-full" pendingLabel="Sending...">
                        Request changes
                      </SubmitButton>
                    </form>
                  </>
                ) : null}
                {canPublish && post.status === "approved" ? (
                  <form action={publishBlogPostAction}>
                    <input type="hidden" name="postId" value={post.id} />
                    <SubmitButton size="sm" className="w-full" pendingLabel="Publishing...">
                      Publish
                    </SubmitButton>
                  </form>
                ) : null}
                {canPublish && post.status === "published" ? (
                  <form action={unpublishBlogPostAction}>
                    <input type="hidden" name="postId" value={post.id} />
                    <SubmitButton size="sm" variant="outline" className="w-full" pendingLabel="Unpublishing...">
                      Unpublish
                    </SubmitButton>
                  </form>
                ) : null}
                {canWrite && post.status !== "archived" ? (
                  <form action={archiveBlogPostAction}>
                    <input type="hidden" name="postId" value={post.id} />
                    <ConfirmSubmit
                      size="sm"
                      variant="destructive"
                      className="w-full"
                      message="Archive this post? It will be removed from the public blog."
                      pendingLabel="Archiving..."
                    >
                      Archive
                    </ConfirmSubmit>
                  </form>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>SEO details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-muted-foreground">
              <p>Reading time: {post.readingMinutes} min</p>
              <p>Meta title: {post.metaTitle.length}/70</p>
              <p>Meta description: {post.metaDescription.length}/180</p>
              <p>Indexing: {post.noindex ? "Noindex" : "Indexable"}</p>
              <p>Published: {post.publishedAt ? formatDateTime(post.publishedAt) : "Not published"}</p>
              <p>Updated: {formatDateTime(post.updatedAt)}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
