import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";
import { ProductStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { requirePagePermission } from "@/features/auth/session.server";
import {
  archiveProductAction,
  updateProductAction,
} from "@/features/products/product.actions";
import {
  getProductForAdmin,
  listBrandOptions,
  listCategoryOptions,
} from "@/features/products/product.service";
import { NotFoundError } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Edit product",
};

export default async function EditProductPage(
  props: PageProps<"/admin/content/products/[productId]">,
) {
  const user = await requirePagePermission("products:write");
  const { productId } = await props.params;

  let product;
  try {
    product = await getProductForAdmin(user, productId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const [brands, categories] = await Promise.all([
    listBrandOptions(user),
    listCategoryOptions(user),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/admin/content/products">
            <ArrowLeft aria-hidden />
            All products
          </Link>
        </Button>
        <PageHeader
          title={product.product_name}
          description={`Last updated ${formatDateTime(product.updated_at)}`}
          actions={<ProductStatusBadge status={product.status} />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Product details</CardTitle>
          <CardDescription>Changes are visible on the website once published.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProductForm
            action={updateProductAction}
            product={product}
            brands={brands}
            categories={categories}
            submitLabel="Save changes"
            pendingLabel="Saving..."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5 text-red-700 dark:text-red-400">
            <Trash2 aria-hidden className="size-4" />
            Delete product
          </CardTitle>
          <CardDescription>
            Deletes remove the product from the website but keep an audit trail.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={archiveProductAction}>
            <input type="hidden" name="productId" value={product.product_id} />
            <ConfirmSubmit
              size="sm"
              variant="destructive"
              message={`Delete "${product.product_name}"? This cannot be undone from the admin.`}
              pendingLabel="Deleting..."
            >
              Delete product
            </ConfirmSubmit>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
