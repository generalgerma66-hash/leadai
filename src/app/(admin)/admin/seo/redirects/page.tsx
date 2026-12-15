import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";

import { PageHeader } from "@/components/admin/page-header";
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
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { requirePagePermission } from "@/features/auth/session.server";
import {
  archiveRedirectAction,
  createRedirectAction,
  updateRedirectAction,
} from "@/features/seo/redirects.actions";
import { REDIRECT_STATUS_CODES } from "@/features/seo/redirect.schema";
import { listRedirects } from "@/features/seo/redirects.service";
import { can } from "@/lib/auth/guards";
import { formatDateTime } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Redirects",
};

export default async function RedirectsPage() {
  const user = await requirePagePermission("seo:read");
  const redirects = await listRedirects(user);
  const canWrite = can(user, "seo:write");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Redirects"
        description="Permanent and temporary redirects applied to public paths. Admin, API and auth paths are excluded for safety."
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/seo">SEO overview</Link>
          </Button>
        }
      />

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Add a redirect</CardTitle>
            <CardDescription>
              Use a 301 for permanent moves. Avoid chains and never point a redirect at admin or login pages.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createRedirectAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="redir-from">From path</Label>
                <Input id="redir-from" name="fromPath" placeholder="/old-page" required maxLength={500} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="redir-to">To path</Label>
                <Input id="redir-to" name="toPath" placeholder="/new-page" required maxLength={500} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="redir-status">Status</Label>
                <Select id="redir-status" name="statusCode" defaultValue="301">
                  {REDIRECT_STATUS_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-center gap-2 pt-6">
                <input id="redir-active" type="checkbox" name="isActive" defaultChecked />
                <Label htmlFor="redir-active">Active</Label>
              </div>
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
                <Label htmlFor="redir-notes">Notes</Label>
                <Textarea id="redir-notes" name="notes" className="min-h-16" maxLength={500} />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <SubmitButton size="sm" pendingLabel="Creating...">
                  Create redirect
                </SubmitButton>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {redirects.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<ArrowLeftRight aria-hidden className="size-4" />}
              title="No redirects yet"
              description="Add a redirect when a public URL changes."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Active</TableHead>
                <TableHead>Hits</TableHead>
                <TableHead>Updated</TableHead>
                {canWrite ? <TableHead className="pr-5 text-right">Actions</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {redirects.map((redirect) => (
                <TableRow key={redirect.id}>
                  <TableCell className="pl-5 font-mono text-xs">{redirect.fromPath}</TableCell>
                  <TableCell className="font-mono text-xs">{redirect.toPath}</TableCell>
                  <TableCell className="tabular-nums">{redirect.statusCode}</TableCell>
                  <TableCell className="text-xs">{redirect.isActive ? "Active" : "Inactive"}</TableCell>
                  <TableCell className="tabular-nums">{redirect.hitCount}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(redirect.updatedAt)}
                  </TableCell>
                  {canWrite ? (
                    <TableCell className="pr-5 text-right">
                      <details className="text-left">
                        <summary className="cursor-pointer text-xs font-medium">Edit</summary>
                        <form action={updateRedirectAction} className="mt-2 w-64 space-y-2">
                          <input type="hidden" name="redirectId" value={redirect.id} />
                          <Input name="fromPath" defaultValue={redirect.fromPath} aria-label="From path" />
                          <Input name="toPath" defaultValue={redirect.toPath} aria-label="To path" />
                          <Select name="statusCode" defaultValue={String(redirect.statusCode)} aria-label="Status code">
                            {REDIRECT_STATUS_CODES.map((code) => (
                              <option key={code} value={code}>
                                {code}
                              </option>
                            ))}
                          </Select>
                          <label className="flex items-center gap-2 text-xs">
                            <input type="checkbox" name="isActive" defaultChecked={redirect.isActive} />
                            Active
                          </label>
                          <SubmitButton size="sm" pendingLabel="Saving...">
                            Save
                          </SubmitButton>
                        </form>
                        <form action={archiveRedirectAction} className="mt-2">
                          <input type="hidden" name="redirectId" value={redirect.id} />
                          <SubmitButton size="sm" variant="destructive" pendingLabel="Archiving...">
                            Archive
                          </SubmitButton>
                        </form>
                      </details>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
