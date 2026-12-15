"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdminUser } from "@/features/auth/session.server";
import {
  formBoolean,
  formOptional,
  formString,
  withMessage,
} from "@/features/admin/action-utils";

import { productCreateSchema, productUpdateSchema } from "./product.schema";
import {
  archiveProduct,
  createProduct,
  setProductStatus,
  updateProduct,
} from "./product.service";

const BASE = "/admin/content/products";

function fail(message: string): never {
  redirect(withMessage(BASE, "error", message));
}

function done(message: string): never {
  revalidatePath(BASE);
  revalidatePath("/products");
  redirect(withMessage(BASE, "notice", message));
}

function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

function readProductFields(formData: FormData) {
  return {
    product_name: formString(formData, "product_name"),
    slug: formOptional(formData, "slug"),
    brand_id: formOptional(formData, "brand_id"),
    category_id: formOptional(formData, "category_id"),
    model: formOptional(formData, "model"),
    short_description: formOptional(formData, "short_description"),
    description_markdown: formOptional(formData, "description_markdown"),
    price_min: formOptional(formData, "price_min"),
    price_max: formOptional(formData, "price_max"),
    price_note: formOptional(formData, "price_note"),
    image_key: formOptional(formData, "image_key"),
    status: formOptional(formData, "status") ?? "draft",
    is_featured: formBoolean(formData, "is_featured"),
  };
}

export async function createProductAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const parsed = productCreateSchema.safeParse(readProductFields(formData));
  if (!parsed.success) fail(firstIssue(parsed.error));

  try {
    await createProduct(principal, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not create the product");
  }
  done("Product created");
}

export async function updateProductAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const productId = formString(formData, "productId");
  if (!productId) fail("Product is required");

  const parsed = productUpdateSchema.safeParse(readProductFields(formData));
  if (!parsed.success) fail(firstIssue(parsed.error));

  try {
    await updateProduct(principal, productId, parsed.data);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the product");
  }
  done("Product updated");
}

export async function setProductStatusAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const productId = formString(formData, "productId");
  const status = formString(formData, "status");
  if (!["draft", "published", "inactive"].includes(status)) fail("Unknown product status");

  try {
    await setProductStatus(
      principal,
      productId,
      status as "draft" | "published" | "inactive",
    );
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not update the product status");
  }
  done("Product status updated");
}

export async function archiveProductAction(formData: FormData): Promise<void> {
  const principal = await requireAdminUser();
  const productId = formString(formData, "productId");
  if (!productId) fail("Product is required");

  try {
    await archiveProduct(principal, productId);
  } catch (error) {
    fail(error instanceof Error ? error.message : "Could not delete the product");
  }
  done("Product deleted");
}
