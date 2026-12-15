import "server-only";

import { getSheetsClient, type SheetsApi } from "./client";
import { createRepository, type SheetRepository } from "./repository";

/** `Blog_Posts` worksheet repository. */

export interface BlogPostRow {
  post_id: string;
  title: string;
  slug: string;
  excerpt?: string;
  content?: string;
  content_markdown?: string;
  author?: string;
  author_id?: string;
  reviewer?: string;
  reviewer_id?: string;
  reviewed_at?: string;
  status?: string;
  featured_image_key?: string;
  hero_media_id?: string;
  hero_alt?: string;
  category?: string;
  tags_json?: string;
  meta_title?: string;
  meta_description?: string;
  seo_title?: string;
  seo_description?: string;
  canonical_url?: string;
  noindex?: string;
  reading_minutes?: number | string;
  ai_assisted?: string;
  ai_job_id?: string;
  published_at?: string;
  scheduled_for?: string;
  created_at: string;
  created_by?: string;
  updated_at: string;
  updated_by?: string;
  version?: number | string;
  archived_at?: string;
}

export const BLOG_POSTS_SHEET = "Blog_Posts" as const;
export const BLOG_POSTS_ID_COLUMN = "post_id" as const;

export function createBlogsRepository(
  api: SheetsApi = getSheetsClient(),
): SheetRepository<BlogPostRow> {
  return createRepository<BlogPostRow>(api, {
    worksheet: BLOG_POSTS_SHEET,
    idColumn: BLOG_POSTS_ID_COLUMN,
    options: { cacheTtlMs: 30_000 },
  });
}

export function findPostBySlug(
  repository: SheetRepository<BlogPostRow>,
  slug: string,
): Promise<BlogPostRow | undefined> {
  return repository.findOne((post) => post.slug === slug);
}
