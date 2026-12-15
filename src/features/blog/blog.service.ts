import "server-only";

import { assertPermission, type Principal } from "@/lib/auth/guards";
import { recordAuditEvent, type AuditRepository } from "@/lib/audit";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  createBlogsRepository,
  type BlogPostRow,
} from "@/lib/google-sheets/blogs";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import { createId } from "@/lib/utils/id";

import {
  BLOG_STATUS_LABELS,
  blogCreateSchema,
  blogUpdateSchema,
  categoryRequiresProfessionalReview,
  computeReadingMinutes,
  type BlogStatus,
} from "./blog.schema";

/**
 * Blog CMS service.
 *
 * Drafts are private. Publishing always requires an approved post and the
 * `blog:publish` permission. Health-adjacent or AI-assisted posts additionally
 * require a recorded professional review (`content:review`). Nothing here can
 * publish AI output directly: the AI studio only creates drafts.
 */

export interface BlogServiceDeps {
  posts?: SheetRepository<BlogPostRow>;
  audits?: AuditRepository;
  now?: () => number;
}

async function auditBlog(
  principal: Principal,
  deps: BlogServiceDeps,
  action: string,
  postId: string,
  summary: string,
): Promise<void> {
  await recordAuditEvent(
    {
      actor: principal as Principal & { email?: string },
      action,
      entityType: "blog_post",
      entityId: postId,
      summary,
    },
    { repository: deps.audits, now: deps.now },
  );
}

export interface BlogPostView {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  contentMarkdown: string;
  category: string;
  tags: string[];
  status: BlogStatus;
  statusLabel: string;
  author?: string;
  reviewer?: string;
  reviewedAt?: string;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl?: string;
  noindex: boolean;
  aiAssisted: boolean;
  aiJobId?: string;
  heroAlt?: string;
  readingMinutes: number;
  publishedAt?: string;
  scheduledFor?: string;
  reviewRequired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BlogFilters {
  status?: string;
  q?: string;
  category?: string;
}

export interface PublishGate {
  canPublish: boolean;
  reasons: string[];
}

export function repository(deps: BlogServiceDeps): SheetRepository<BlogPostRow> {
  return deps.posts ?? createBlogsRepository();
}

export function parseBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value !== "string") return false;
  return ["true", "1", "yes", "y", "on"].includes(value.trim().toLowerCase());
}

export function parseTags(value: string | undefined): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((tag): tag is string => typeof tag === "string") : [];
  } catch {
    return value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);
  }
}

export function toBlogPostView(row: BlogPostRow): BlogPostView {
  const status = (row.status ?? "draft") as BlogStatus;
  return {
    id: row.post_id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt ?? "",
    contentMarkdown: row.content_markdown ?? row.content ?? "",
    category: row.category ?? "Guides",
    tags: parseTags(row.tags_json),
    status,
    statusLabel: BLOG_STATUS_LABELS[status] ?? status,
    author: row.author || undefined,
    reviewer: row.reviewer || undefined,
    reviewedAt: row.reviewed_at || undefined,
    metaTitle: row.meta_title ?? row.seo_title ?? row.title,
    metaDescription: row.meta_description ?? row.seo_description ?? row.excerpt ?? "",
    canonicalUrl: row.canonical_url || undefined,
    noindex: parseBoolean(row.noindex),
    aiAssisted: parseBoolean(row.ai_assisted),
    aiJobId: row.ai_job_id || undefined,
    heroAlt: row.hero_alt || undefined,
    readingMinutes: Number(row.reading_minutes) || computeReadingMinutes(row.content_markdown ?? ""),
    publishedAt: row.published_at || undefined,
    scheduledFor: row.scheduled_for || undefined,
    reviewRequired: categoryRequiresProfessionalReview(row.category),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function evaluatePublishGate(post: BlogPostView): PublishGate {
  const reasons: string[] = [];
  if (post.status !== "approved") {
    reasons.push("The post must be approved by a reviewer before it can be published");
  }
  if ((post.reviewRequired || post.aiAssisted) && (!post.reviewer || !post.reviewedAt)) {
    reasons.push("A professional review must be recorded before this post can be published");
  }
  if (!post.noindex && post.contentMarkdown.trim().length < 120) {
    reasons.push("Add more substantive content before publishing an indexable page");
  }
  return { canPublish: reasons.length === 0, reasons };
}

async function assertSlugAvailable(
  posts: SheetRepository<BlogPostRow>,
  slug: string,
  exceptId?: string,
): Promise<void> {
  const duplicate = await posts.findOne(
    (row) => row.slug === slug && row.post_id !== exceptId && !row.archived_at,
  );
  if (duplicate) throw new ConflictError("Another post already uses that slug");
}

export async function listBlogPosts(
  principal: Principal,
  filters: BlogFilters = {},
  deps: BlogServiceDeps = {},
): Promise<BlogPostView[]> {
  assertPermission(principal, "blog:read");
  const query = filters.q?.trim().toLowerCase();
  const rows = await repository(deps).list();
  return rows
    .filter((row) => !row.archived_at || filters.status === "archived")
    .filter((row) => (filters.status ? row.status === filters.status : true))
    .filter((row) => (filters.category ? row.category === filters.category : true))
    .filter((row) =>
      query
        ? row.title.toLowerCase().includes(query) ||
          row.slug.toLowerCase().includes(query) ||
          (row.category ?? "").toLowerCase().includes(query)
        : true,
    )
    .map(toBlogPostView)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getBlogPost(
  principal: Principal,
  postId: string,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "blog:read");
  const row = await repository(deps).findById(postId);
  if (!row) throw new NotFoundError("Blog post not found");
  return toBlogPostView(row);
}

export async function createBlogPost(
  principal: Principal,
  rawInput: unknown,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "blog:write");
  const input = blogCreateSchema.parse(rawInput);
  const posts = repository(deps);
  await assertSlugAvailable(posts, input.slug);
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();

  const row: BlogPostRow = {
    post_id: createId("POST"),
    title: input.title,
    slug: input.slug,
    excerpt: input.excerpt,
    content: input.contentMarkdown,
    content_markdown: input.contentMarkdown,
    author: input.author,
    author_id: principal.id,
    status: "draft",
    featured_image_key: input.featuredImageKey,
    hero_alt: input.heroAlt,
    category: input.category,
    tags_json: JSON.stringify(input.tags),
    meta_title: input.metaTitle,
    meta_description: input.metaDescription,
    canonical_url: input.canonicalUrl ?? `/blog/${input.slug}`,
    noindex: input.noindex ? "TRUE" : "FALSE",
    reading_minutes: computeReadingMinutes(input.contentMarkdown),
    ai_assisted: input.aiAssisted ? "TRUE" : "FALSE",
    ai_job_id: input.aiJobId,
    created_at: nowIso,
    created_by: principal.id,
    updated_at: nowIso,
    updated_by: principal.id,
    version: 1,
  };
  return toBlogPostView(await posts.create(row));
}

export async function updateBlogPost(
  principal: Principal,
  postId: string,
  rawInput: unknown,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "blog:write");
  const input = blogUpdateSchema.parse(rawInput);
  const posts = repository(deps);
  const existing = await posts.findById(postId);
  if (!existing || existing.archived_at) throw new NotFoundError("Blog post not found");

  const patch: Partial<BlogPostRow> = {
    updated_at: new Date(deps.now?.() ?? Date.now()).toISOString(),
    updated_by: principal.id,
  };
  if (input.title !== undefined) patch.title = input.title;
  if (input.slug !== undefined) {
    await assertSlugAvailable(posts, input.slug, postId);
    patch.slug = input.slug;
  }
  if (input.excerpt !== undefined) patch.excerpt = input.excerpt;
  if (input.contentMarkdown !== undefined) {
    patch.content = input.contentMarkdown;
    patch.content_markdown = input.contentMarkdown;
    patch.reading_minutes = computeReadingMinutes(input.contentMarkdown);
  }
  if (input.category !== undefined) patch.category = input.category;
  if (input.tags !== undefined) patch.tags_json = JSON.stringify(input.tags);
  if (input.metaTitle !== undefined) patch.meta_title = input.metaTitle;
  if (input.metaDescription !== undefined) patch.meta_description = input.metaDescription;
  if (input.canonicalUrl !== undefined) patch.canonical_url = input.canonicalUrl;
  if (input.noindex !== undefined) patch.noindex = input.noindex ? "TRUE" : "FALSE";
  if (input.author !== undefined) patch.author = input.author;
  if (input.heroAlt !== undefined) patch.hero_alt = input.heroAlt;
  if (input.featuredImageKey !== undefined) patch.featured_image_key = input.featuredImageKey;
  if (input.aiAssisted !== undefined) patch.ai_assisted = input.aiAssisted ? "TRUE" : "FALSE";
  if (input.aiJobId !== undefined) patch.ai_job_id = input.aiJobId;

  const updated = await posts.update(postId, patch);
  return toBlogPostView(updated);
}

export async function submitBlogPostForReview(
  principal: Principal,
  postId: string,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "blog:write");
  const posts = repository(deps);
  const existing = await posts.findById(postId);
  if (!existing || existing.archived_at) throw new NotFoundError("Blog post not found");
  if (existing.status !== "draft") {
    throw new ValidationError("Only drafts can be submitted for review");
  }
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toBlogPostView(
    await posts.update(postId, {
      status: "in_review",
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

/**
 * Records a professional review sign-off. The reviewer identity and timestamp
 * are written so the publish gate can verify a real review happened.
 */
export async function approveBlogPost(
  principal: Principal,
  postId: string,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "content:review");
  const posts = repository(deps);
  const existing = await posts.findById(postId);
  if (!existing || existing.archived_at) throw new NotFoundError("Blog post not found");
  if (existing.status !== "in_review" && existing.status !== "draft") {
    throw new ValidationError("Only drafts or in-review posts can be approved");
  }
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const reviewedAt = nowIso;
  const reviewerName = principal.id;
  const updated = await posts.update(postId, {
    status: "approved",
    reviewer: reviewerName,
    reviewer_id: principal.id,
    reviewed_at: reviewedAt,
    updated_at: nowIso,
    updated_by: principal.id,
  });
  await auditBlog(principal, deps, "blog.approved", postId, "Blog post approved");
  return toBlogPostView(updated);
}

export async function requestBlogChanges(
  principal: Principal,
  postId: string,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "content:review");
  const posts = repository(deps);
  const existing = await posts.findById(postId);
  if (!existing || existing.archived_at) throw new NotFoundError("Blog post not found");
  if (existing.status !== "in_review") {
    throw new ValidationError("Only in-review posts can be sent back for changes");
  }
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toBlogPostView(
    await posts.update(postId, {
      status: "draft",
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export async function publishBlogPost(
  principal: Principal,
  postId: string,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "blog:publish");
  const posts = repository(deps);
  const existing = await posts.findById(postId);
  if (!existing || existing.archived_at) throw new NotFoundError("Blog post not found");
  const view = toBlogPostView(existing);

  if (view.status === "published") {
    throw new ValidationError("This post is already published");
  }
  const gate = evaluatePublishGate(view);
  if (!gate.canPublish) {
    throw new ValidationError(gate.reasons[0] ?? "This post is not ready to publish");
  }

  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const updated = await posts.update(postId, {
    status: "published",
    published_at: nowIso,
    scheduled_for: undefined,
    canonical_url: existing.canonical_url || `/blog/${existing.slug}`,
    updated_at: nowIso,
    updated_by: principal.id,
  });
  await auditBlog(principal, deps, "blog.published", postId, "Blog post published");
  return toBlogPostView(updated);
}

export async function archiveBlogPost(
  principal: Principal,
  postId: string,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "blog:write");
  const posts = repository(deps);
  const existing = await posts.findById(postId);
  if (!existing) throw new NotFoundError("Blog post not found");
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  return toBlogPostView(
    await posts.update(postId, {
      status: "archived",
      archived_at: nowIso,
      updated_at: nowIso,
      updated_by: principal.id,
    }),
  );
}

export async function unpublishBlogPost(
  principal: Principal,
  postId: string,
  deps: BlogServiceDeps = {},
): Promise<BlogPostView> {
  assertPermission(principal, "blog:publish");
  const posts = repository(deps);
  const existing = await posts.findById(postId);
  if (!existing || existing.archived_at) throw new NotFoundError("Blog post not found");
  if (existing.status !== "published") {
    throw new ValidationError("Only published posts can be unpublished");
  }
  const nowIso = new Date(deps.now?.() ?? Date.now()).toISOString();
  const updated = await posts.update(postId, {
    status: "draft",
    published_at: undefined,
    updated_at: nowIso,
    updated_by: principal.id,
  });
  await auditBlog(principal, deps, "blog.unpublished", postId, "Blog post unpublished");
  return toBlogPostView(updated);
}
