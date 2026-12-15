"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { formBoolean, formOptional, formString, withMessage } from "@/features/admin/action-utils";
import { requireAdminUser } from "@/features/auth/session.server";

import { blogCreateSchema, blogUpdateSchema } from "./blog.schema";
import {
  approveBlogPost,
  archiveBlogPost,
  createBlogPost,
  publishBlogPost,
  requestBlogChanges,
  submitBlogPostForReview,
  unpublishBlogPost,
  updateBlogPost,
} from "./blog.service";

const BASE = "/admin/content/blog";

function fail(message: string): never {
  redirect(withMessage(BASE, "error", message));
}

function done(message: string): never {
  revalidatePath(BASE);
  revalidatePath("/blog");
  redirect(withMessage(BASE, "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

function postInput(formData: FormData) {
  return {
    title: formString(formData, "title"),
    slug: formOptional(formData, "slug"),
    excerpt: formString(formData, "excerpt"),
    contentMarkdown: formString(formData, "contentMarkdown"),
    category: formString(formData, "category"),
    tags: formOptional(formData, "tags"),
    metaTitle: formString(formData, "metaTitle"),
    metaDescription: formString(formData, "metaDescription"),
    canonicalUrl: formOptional(formData, "canonicalUrl"),
    noindex: formBoolean(formData, "noindex"),
    author: formString(formData, "author"),
    heroAlt: formOptional(formData, "heroAlt"),
    featuredImageKey: formOptional(formData, "featuredImageKey"),
    aiAssisted: formBoolean(formData, "aiAssisted"),
    aiJobId: formOptional(formData, "aiJobId"),
  };
}

export async function createBlogPostAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const parsed = blogCreateSchema.safeParse(postInput(formData));
  if (!parsed.success) fail(firstIssue(parsed.error));
  try {
    const post = await createBlogPost(principal, parsed.data);
    revalidatePath(BASE);
    redirect(withMessage(`${BASE}/${post.id}`, "notice", "Draft created"));
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not create the draft");
  }
}

export async function updateBlogPostAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const postId = formString(formData, "postId");
  if (!postId) fail("Post is required");
  const parsed = blogUpdateSchema.safeParse({
    title: formString(formData, "title"),
    slug: formOptional(formData, "slug"),
    excerpt: formString(formData, "excerpt"),
    contentMarkdown: formString(formData, "contentMarkdown"),
    category: formString(formData, "category"),
    tags: formOptional(formData, "tags"),
    metaTitle: formString(formData, "metaTitle"),
    metaDescription: formString(formData, "metaDescription"),
    canonicalUrl: formOptional(formData, "canonicalUrl"),
    noindex: formBoolean(formData, "noindex"),
    author: formString(formData, "author"),
    heroAlt: formOptional(formData, "heroAlt"),
    featuredImageKey: formOptional(formData, "featuredImageKey"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));
  try {
    await updateBlogPost(principal, postId, parsed.data);
    revalidatePath(`${BASE}/${postId}`);
    done("Draft saved");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not save the draft");
  }
}

export async function submitBlogPostAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const postId = formString(formData, "postId");
  if (!postId) fail("Post is required");
  try {
    await submitBlogPostForReview(principal, postId);
    revalidatePath(`${BASE}/${postId}`);
    done("Sent for review");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not submit the post");
  }
}

export async function approveBlogPostAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const postId = formString(formData, "postId");
  if (!postId) fail("Post is required");
  try {
    await approveBlogPost(principal, postId);
    revalidatePath(`${BASE}/${postId}`);
    done("Review recorded and post approved");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not approve the post");
  }
}

export async function requestBlogChangesAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const postId = formString(formData, "postId");
  if (!postId) fail("Post is required");
  try {
    await requestBlogChanges(principal, postId);
    revalidatePath(`${BASE}/${postId}`);
    done("Sent back to the editor for changes");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the post");
  }
}

export async function publishBlogPostAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const postId = formString(formData, "postId");
  if (!postId) fail("Post is required");
  try {
    const post = await publishBlogPost(principal, postId);
    revalidatePath(`${BASE}/${postId}`);
    revalidatePath("/blog");
    revalidatePath(`/blog/${post.slug}`);
    revalidatePath("/sitemap.xml");
    done("Post published");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not publish the post");
  }
}

export async function unpublishBlogPostAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const postId = formString(formData, "postId");
  if (!postId) fail("Post is required");
  try {
    await unpublishBlogPost(principal, postId);
    revalidatePath(`${BASE}/${postId}`);
    revalidatePath("/blog");
    revalidatePath("/sitemap.xml");
    done("Post unpublished and returned to draft");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not unpublish the post");
  }
}

export async function archiveBlogPostAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const postId = formString(formData, "postId");
  if (!postId) fail("Post is required");
  try {
    await archiveBlogPost(principal, postId);
    revalidatePath(`${BASE}/${postId}`);
    done("Post archived");
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not archive the post");
  }
}

export async function generateBlankDraftAction(): Promise<void> {
  const principal = await requireAdminUser();
  try {
    const post = await createBlogPost(principal, {
      title: "Untitled draft",
      excerpt: "Add a short excerpt before submitting for review.",
      contentMarkdown: "## Overview\n\nWrite the article body here.",
      category: "Guides",
      metaTitle: "Untitled draft",
      metaDescription: "Add a meta description before submitting for review.",
      author: "HearLead editorial",
      noindex: true,
    });
    revalidatePath(BASE);
    redirect(withMessage(`${BASE}/${post.id}`, "notice", "Blank draft created"));
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not create a draft");
  }
}
