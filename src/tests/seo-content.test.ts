import { describe, expect, it } from "vitest";

import type { Principal } from "@/lib/auth/guards";
import type { SheetRepository } from "@/lib/google-sheets/repository";
import type { BlogPostRow } from "@/lib/google-sheets/blogs";
import type { LocationRow } from "@/lib/google-sheets/locations";
import type { RedirectRow } from "@/lib/google-sheets/redirects";

import {
  approveBlogPost,
  createBlogPost,
  evaluatePublishGate,
  publishBlogPost,
  submitBlogPostForReview,
  toBlogPostView,
  type BlogPostView,
} from "@/features/blog/blog.service";
import { categoryRequiresProfessionalReview } from "@/features/blog/blog.schema";
import { parseMarkdownIntoSections } from "@/features/blog/blog.public";
import {
  evaluateLocationPublishGate,
  publishLocation,
  toLocationView,
} from "@/features/locations/location.service";
import { normalizePath, isReservedRedirectPath } from "@/features/seo/redirect.schema";
import { resolveRedirect } from "@/features/seo/redirects.service";

const ADMIN: Principal = { id: "USR_ADMIN", role: "super_admin" };

function fakeRepository<T extends object>(idKey: keyof T, seed: T[] = []): SheetRepository<T> {
  const rows = [...seed];
  const idOf = (row: T) => String((row as Record<string, unknown>)[idKey as string]);
  const repo = {
    rows,
    worksheet: "Test" as never,
    list: async () => [...rows],
    findById: async (id: string) => rows.find((row) => idOf(row) === id),
    findOne: async (predicate: (row: T) => boolean) => rows.find(predicate),
    filter: async (predicate: (row: T) => boolean) => rows.filter(predicate),
    exists: async (predicate: (row: T) => boolean) => rows.some(predicate),
    findDuplicate: async (predicate: (row: T) => boolean) => rows.find(predicate),
    count: async () => rows.length,
    create: async (record: T) => {
      rows.push(record);
      return record;
    },
    createMany: async (records: T[]) => {
      rows.push(...records);
      return records;
    },
    update: async (id: string, patch: Partial<T>) => {
      const row = rows.find((item) => idOf(item) === id);
      if (!row) throw new Error(`Missing row ${id}`);
      Object.assign(row, patch);
      return row;
    },
  };
  return repo as unknown as SheetRepository<T>;
}

const BASE_INPUT = {
  title: "How to compare hearing aids",
  slug: "compare-hearing-aids",
  excerpt: "A practical framework for comparing hearing aids without pressure.",
  contentMarkdown: `## Start with an assessment\n\n${"Ask for a clear explanation of the results. ".repeat(20)}`,
  category: "Buying guide",
  metaTitle: "How to compare hearing aids in India",
  metaDescription: "A practical framework for comparing hearing aids in India without pressure.",
  author: "HearLead editorial",
  noindex: false,
};

describe("blog editorial workflow", () => {
  it("flags health-adjacent categories for professional review", () => {
    expect(categoryRequiresProfessionalReview("Buying guide")).toBe(true);
    expect(categoryRequiresProfessionalReview("Hearing care")).toBe(true);
    expect(categoryRequiresProfessionalReview("Company news")).toBe(false);
  });

  it("cannot publish before review and approval", async () => {
    const posts = fakeRepository<BlogPostRow>("post_id");
    const post = await createBlogPost(ADMIN, BASE_INPUT, { posts });
    await expect(publishBlogPost(ADMIN, post.id, { posts })).rejects.toThrow();

    const submitted = await submitBlogPostForReview(ADMIN, post.id, { posts });
    expect(submitted.status).toBe("in_review");
    await expect(publishBlogPost(ADMIN, post.id, { posts })).rejects.toThrow();

    const approved = await approveBlogPost(ADMIN, post.id, { posts });
    expect(approved.status).toBe("approved");
    expect(approved.reviewedAt).toBeTruthy();

    const published = await publishBlogPost(ADMIN, post.id, { posts });
    expect(published.status).toBe("published");
    expect(published.publishedAt).toBeTruthy();
  });

  it("blocks an approved health post that has no recorded review", () => {
    const view: BlogPostView = {
      ...toBlogPostView({
        post_id: "POST_1",
        title: "Guide",
        slug: "guide",
        status: "approved",
        category: "Buying guide",
        content_markdown: "word ".repeat(60),
        meta_title: "Guide",
        meta_description: "A short description for the guide.",
        created_at: "2026-12-12T00:00:00.000Z",
        updated_at: "2026-12-12T00:00:00.000Z",
      }),
      status: "approved",
    };
    expect(evaluatePublishGate(view).canPublish).toBe(false);
  });

  it("requires an AI job reference for AI-assisted drafts", () => {
    expect(() =>
      createBlogPost(ADMIN, { ...BASE_INPUT, aiAssisted: true }, {
        posts: fakeRepository<BlogPostRow>("post_id"),
      }),
    ).rejects.toThrow();
  });
});

describe("markdown parsing", () => {
  it("turns headings, paragraphs and bullets into sections", () => {
    const sections = parseMarkdownIntoSections(
      "# Title\n\n## First\n\nHello **world**.\n\n- one\n- two\n\n## Second\n\nMore text.",
    );
    expect(sections).toHaveLength(2);
    expect(sections[0]?.heading).toBe("First");
    expect(sections[0]?.paragraphs[0]).toBe("Hello world.");
    expect(sections[0]?.bullets).toEqual(["one", "two"]);
    expect(sections[1]?.heading).toBe("Second");
  });
});

describe("location publish gate", () => {
  const base: LocationRow = {
    location_id: "LOC_1",
    state: "Maharashtra",
    state_slug: "maharashtra",
    city: "Pune",
    city_slug: "pune",
    slug: "maharashtra/pune",
    service_available: "TRUE",
    page_title: "Hearing aids in Pune",
    description: "Guidance and referrals for hearing aids in Pune.",
    content_markdown: "word ".repeat(100),
    is_physical_clinic: "FALSE",
    status: "approved",
    seo_title: "Hearing aids in Pune",
    seo_description: "Guidance and referrals for hearing aids in Pune.",
    content_reviewed_by: "USR_REV",
    content_reviewed_at: "2026-12-12T00:00:00.000Z",
    created_at: "2026-12-12T00:00:00.000Z",
    updated_at: "2026-12-12T00:00:00.000Z",
  };

  it("allows a reviewed, serviceable, substantive page", () => {
    expect(evaluateLocationPublishGate(toLocationView(base)).canPublish).toBe(true);
  });

  it("blocks unserviceable or unreviewed pages", () => {
    expect(
      evaluateLocationPublishGate(toLocationView({ ...base, service_available: "FALSE" })).canPublish,
    ).toBe(false);
    expect(
      evaluateLocationPublishGate(toLocationView({ ...base, content_reviewed_at: undefined })).canPublish,
    ).toBe(false);
  });

  it("refuses to publish a draft location", async () => {
    const locations = fakeRepository<LocationRow>("location_id", [{ ...base, status: "draft" }]);
    await expect(publishLocation(ADMIN, "LOC_1", { locations })).rejects.toThrow();
  });
});

describe("redirects", () => {
  it("normalises and rejects reserved admin paths", () => {
    expect(normalizePath("/old-page/?utm=1")).toBe("/old-page");
    expect(normalizePath("old-page/")).toBe("/old-page");
    expect(isReservedRedirectPath("/admin/seo")).toBe(true);
    expect(isReservedRedirectPath("/blog/post")).toBe(false);
  });

  it("follows a chain and refuses cycles", async () => {
    const redirects = fakeRepository<RedirectRow>("id", [
      {
        id: "R1",
        from_path: "/a",
        to_path: "/b",
        status_code: 301,
        is_active: "TRUE",
        created_at: "2026-12-12T00:00:00.000Z",
        updated_at: "2026-12-12T00:00:00.000Z",
      },
      {
        id: "R2",
        from_path: "/b",
        to_path: "/c",
        status_code: 301,
        is_active: "TRUE",
        created_at: "2026-12-12T00:00:00.000Z",
        updated_at: "2026-12-12T00:00:00.000Z",
      },
    ]);
    await expect(resolveRedirect("/a", { redirects })).resolves.toEqual({
      toPath: "/c",
      statusCode: 301,
    });

    const cyclic = fakeRepository<RedirectRow>("id", [
      {
        id: "R1",
        from_path: "/x",
        to_path: "/y",
        status_code: 301,
        is_active: "TRUE",
        created_at: "2026-12-12T00:00:00.000Z",
        updated_at: "2026-12-12T00:00:00.000Z",
      },
      {
        id: "R2",
        from_path: "/y",
        to_path: "/x",
        status_code: 301,
        is_active: "TRUE",
        created_at: "2026-12-12T00:00:00.000Z",
        updated_at: "2026-12-12T00:00:00.000Z",
      },
    ]);
    await expect(resolveRedirect("/x", { redirects: cyclic })).resolves.toBeUndefined();
  });
});
