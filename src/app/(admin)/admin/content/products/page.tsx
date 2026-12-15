import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";
import { ProductStatusBadge } from "@/components/admin/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePagePermission } from "@/features/auth/session.server";
import { flattenSearchParams } from "@/features/admin/search-params";
import { createProductAction } from "@/features/products/product.actions";
import { PRODUCT_STATUSES } from "@/features/products/product.schema";
import {
  listBrandOptions,
  listCategoryOptions,
  listProductsForAdmin,
} from "@/features/products/product.service";
import { can } from "@/lib/auth/guards";
import { formatCurrency, formatDate, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Products",
};

export default async function ProductsPage(props: PageProps<"/admin/content/products">) {
  const user = await requirePagePermission("products:read");
  const searchParams = await props.searchParams;
  const flat = flattenSearchParams(searchParams);
  const filters = {
    q: flat.q,
    status: flat.status,
    brandId: flat.brandId,
  };

  const [products, brands, categories] = await Promise.all([
    listProductsForAdmin(user, filters),
    listBrandOptions(user),
    listCategoryOptions(user),
  ]);

  const brandNames = new Map(brands.map((brand) => [brand.brand_id, brand.brand_name]));
  const categoryNames = new Map(
    categories.map((category) => [category.category_id, category.category_name]),
  );
  const canWrite = can(user, "products:write");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Products"
        description="Manage the hearing aid catalogue shown on the public website."
      />

      <form method="get" className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="product-search">Search</Label>
          <Input id="product-search" name="q" defaultValue={filters.q ?? ""} placeholder="Product name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="product-status-filter">Status</Label>
          <Select id="product-status-filter" name="status" defaultValue={filters.status ?? ""}>
            <option value="">All statuses</option>
            {PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {humanize(status)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="product-brand-filter">Brand</Label>
          <Select id="product-brand-filter" name="brandId" defaultValue={filters.brandId ?? ""}>
            <option value="">All brands</option>
            {brands.map((brand) => (
              <option key={brand.brand_id} value={brand.brand_id}>
                {brand.brand_name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
          <Button type="submit" size="sm">
            Filter
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/admin/content/products">Reset</Link>
          </Button>
        </div>
      </form>

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Add a product</CardTitle>
            <CardDescription>New products start as drafts until published.</CardDescription>
          </CardHeader>
          <CardContent>
            <details>
              <summary className="cursor-pointer text-sm font-medium">Open product form</summary>
              <div className="mt-4">
                <ProductForm
                  action={createProductAction}
                  brands={brands}
                  categories={categories}
                  submitLabel="Create product"
                  pendingLabel="Creating..."
                />
              </div>
            </details>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {products.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Package aria-hidden className="size-4" />}
              title="No products found"
              description="Create a product or adjust the filters above."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Product</TableHead>
                <TableHead>Brand</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Updated</TableHead>
                <TableHead className="pr-5 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.product_id}>
                  <TableCell className="pl-5">
                    <p className="font-medium">{product.product_name}</p>
                    <p className="text-xs text-muted-foreground">{product.model ?? product.slug}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {product.brand_id ? (brandNames.get(product.brand_id) ?? "—") : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {product.category_id ? (categoryNames.get(product.category_id) ?? "—") : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatCurrency(product.price_min)}
                    {product.price_max ? ` – ${formatCurrency(product.price_max)}` : ""}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <ProductStatusBadge status={product.status} />
                      {product.is_featured === "TRUE" ? <Badge variant="info">Featured</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(product.updated_at)}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    {canWrite ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/admin/content/products/${product.product_id}`}>Edit</Link>
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">View only</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
