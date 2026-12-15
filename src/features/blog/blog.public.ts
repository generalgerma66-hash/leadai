import "server-only";

import { blogArticles, type BlogArticle, type BlogSection } from "@/config/blog";
import { createBlogsRepository, type BlogPostRow } from "@/lib/google-sheets/blogs";

/**
 * Public blog reader.
 *
 * Prefers published posts from the `Blog_Posts` worksheet and falls back to the
 * bundled seed articles when the Sheets backend is unavailable (for example in
 * a build without credentials). Only posts with status `published` are exposed.
 */

export interface PublicBlogPost {
  slug: string;
  title: string;
  description: string;
  category: string;
  author?: string;
  published: string;
  updated: string;
  readingMinutes: number;
  sections: BlogSection[];
  noindex: boolean;
}

export interface PublicBlogPostMeta extends Omit<PublicBlogPost, "sections"> {
  sections: BlogSection[];
}

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .trim();
}

/** Minimal markdown -> sections parser for CMS-authored article bodies. */
export function parseMarkdownIntoSections(markdown: string): BlogSection[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const sections: BlogSection[] = [];
  let current: BlogSection | undefined;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    const text = stripInlineMarkdown(paragraph.join(" "));
    paragraph = [];
    if (!text) return;
    if (!current) current = { heading: "Overview", paragraphs: [] };
    current.paragraphs.push(text);
  };

  const flushSection = () => {
    flushParagraph();
    if (current && (current.paragraphs.length > 0 || current.bullets?.length)) {
      sections.push(current);
    }
    current = undefined;
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (/^#{1,6}\s+/.test(line)) {
      const heading = stripInlineMarkdown(line.replace(/^#{1,6}\s+/, ""));
      if (/^#\s/.test(line) && sections.length === 0 && !current) continue;
      flushSection();
      current = { heading: heading || "Overview", paragraphs: [] };
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      flushParagraph();
      if (!current) current = { heading: "Overview", paragraphs: [] };
      const bullet = stripInlineMarkdown(line.replace(/^\s*([-*]|\d+\.)\s+/, ""));
      if (bullet) current.bullets = [...(current.bullets ?? []), bullet];
      continue;
    }
    if (line.trim() === "") {
      flushParagraph();
      continue;
    }
    if (line.startsWith(">")) {
      paragraph.push(line.replace(/^>\s?/, ""));
      continue;
    }
    paragraph.push(line);
  }
  flushSection();
  return sections.length > 0 ? sections : [{ heading: "Overview", paragraphs: [stripInlineMarkdown(markdown)] }];
}

function isoDate(value: string | undefined, fallback: string): string {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString().slice(0, 10);
}

function rowToPublicPost(row: BlogPostRow): PublicBlogPost {
  const markdown = row.content_markdown ?? row.content ?? "";
  const published = isoDate(row.published_at, new Date(row.created_at).toISOString().slice(0, 10));
  const updated = isoDate(row.updated_at, published);
  return {
    slug: row.slug,
    title: row.title,
    description: row.excerpt ?? row.meta_description ?? "",
    category: row.category ?? "Guides",
    author: row.author || undefined,
    published,
    updated,
    readingMinutes: Number(row.reading_minutes) || 1,
    sections: parseMarkdownIntoSections(markdown),
    noindex: ["true", "1", "yes", "on"].includes(String(row.noindex ?? "").toLowerCase()),
  };
}

function staticToPublicPost(article: BlogArticle): PublicBlogPost {
  return {
    slug: article.slug,
    title: article.title,
    description: article.description,
    category: article.category,
    published: article.published,
    updated: article.updated,
    readingMinutes: article.readingMinutes,
    sections: article.sections,
    noindex: false,
  };
}

function isPublished(row: BlogPostRow, now: number): boolean {
  if (row.archived_at || row.status !== "published") return false;
  if (!row.published_at) return true;
  const publishedAt = Date.parse(row.published_at);
  return Number.isNaN(publishedAt) || publishedAt <= now;
}

export function staticBlogFallback(): PublicBlogPost[] {
  return blogArticles.map(staticToPublicPost);
}

export async function loadPublishedBlogPosts(): Promise<PublicBlogPost[]> {
  "use cache";
  try {
    const rows = await createBlogsRepository().list();
    const now = Date.now();
    const published = rows
      .filter((row) => isPublished(row, now))
      .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""));
    if (published.length > 0) return published.map(rowToPublicPost);
  } catch {
    // Fall through to bundled seed articles when Sheets is unavailable.
  }
  return staticBlogFallback();
}

export async function loadPublishedBlogPost(slug: string): Promise<PublicBlogPost | undefined> {
  "use cache";
  try {
    const rows = await createBlogsRepository().filter((row) => row.slug === slug);
    const now = Date.now();
    const post = rows.find((row) => isPublished(row, now));
    if (post) return rowToPublicPost(post);
  } catch {
    // Fall through to the bundled seed articles.
  }
  return staticBlogFallback().find((article) => article.slug === slug);
}
