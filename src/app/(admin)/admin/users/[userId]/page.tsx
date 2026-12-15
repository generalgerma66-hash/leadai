import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { PasswordResetLinkForm } from "@/components/admin/password-reset-forms";
import { PageHeader } from "@/components/admin/page-header";
import { UserStatusBadge } from "@/components/admin/status-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requirePagePermission } from "@/features/auth/session.server";
import { updateUserAction } from "@/features/users/user.actions";
import { getUserForAdmin } from "@/features/users/user.service";
import { ROLES } from "@/config/permissions";
import { USER_STATUSES } from "@/types/domain";
import { NotFoundError } from "@/lib/errors";
import { formatDateTime, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Manage user",
};

export default async function EditUserPage(props: PageProps<"/admin/users/[userId]">) {
  const actor = await requirePagePermission("users:manage");
  const { userId } = await props.params;

  let member;
  try {
    member = await getUserForAdmin(actor, userId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const isSelf = member.id === actor.id;

  return (
    <div className="space-y-4">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/admin/users">
            <ArrowLeft aria-hidden />
            All users
          </Link>
        </Button>
        <PageHeader
          title={member.name}
          description={`${member.email} · joined ${formatDateTime(member.createdAt)}`}
          actions={<UserStatusBadge status={member.status} />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Account details</CardTitle>
          <CardDescription>
            {isSelf
              ? "You can update your own name and mobile, but not your role or status."
              : "Changing the role or suspending an account signs the user out everywhere."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={updateUserAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="userId" value={member.id} />
            <div className="space-y-1.5">
              <Label htmlFor="edit-name">Full name</Label>
              <Input id="edit-name" name="name" defaultValue={member.name} minLength={2} maxLength={80} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-email">Email</Label>
              <Input id="edit-email" value={member.email} disabled readOnly />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-mobile">Mobile</Label>
              <Input id="edit-mobile" name="mobile" defaultValue={member.mobile ?? ""} maxLength={20} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-role">Role</Label>
              <Select id="edit-role" name="role" defaultValue={member.role} disabled={isSelf}>
                {ROLES.map((role) => (
                  <option key={role} value={role}>
                    {humanize(role)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-status">Status</Label>
              <Select id="edit-status" name="status" defaultValue={member.status} disabled={isSelf}>
                {USER_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {humanize(status)}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-password">Reset password</Label>
              <Input
                id="edit-password"
                type="password"
                name="password"
                minLength={12}
                autoComplete="new-password"
                placeholder="Leave blank to keep current password"
              />
            </div>
            <div className="sm:col-span-2">
              <SubmitButton size="sm" pendingLabel="Saving...">
                Save changes
              </SubmitButton>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Password reset link</CardTitle>
          <CardDescription>
            Generate a one-time link and share it only through a trusted channel. The link expires soon and
            signs the user out everywhere when used.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordResetLinkForm userId={member.id} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security notes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-muted-foreground">
          <p>Passwords are stored as salted hashes and cannot be viewed.</p>
          <p>Suspending a user or resetting their password invalidates active sessions.</p>
          <p>Role changes take effect immediately on the next request.</p>
        </CardContent>
      </Card>
    </div>
  );
}
