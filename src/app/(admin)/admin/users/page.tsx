import type { Metadata } from "next";
import Link from "next/link";
import { UserCog } from "lucide-react";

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
import { requirePagePermission } from "@/features/auth/session.server";
import { createUserAction } from "@/features/users/user.actions";
import { listUsers } from "@/features/users/user.service";
import { ROLES } from "@/config/permissions";
import { can } from "@/lib/auth/guards";
import { formatDateTime, humanize } from "@/lib/format";

export const instant = false;

export const metadata: Metadata = {
  title: "Users",
};

export default async function UsersPage() {
  const user = await requirePagePermission("users:read");
  const users = await listUsers(user);
  const canManage = can(user, "users:manage");

  return (
    <div className="space-y-4">
      <PageHeader
        title="Team"
        description="Staff accounts, roles and access. Every change is audited."
      />

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Invite a team member</CardTitle>
            <CardDescription>Create a staff account with an initial password.</CardDescription>
          </CardHeader>
          <CardContent>
            <details>
              <summary className="cursor-pointer text-sm font-medium">Open invite form</summary>
              <form action={createUserAction} className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="user-name">Full name</Label>
                  <Input id="user-name" name="name" required minLength={2} maxLength={80} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="user-email">Email</Label>
                  <Input id="user-email" type="email" name="email" required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="user-mobile">Mobile</Label>
                  <Input id="user-mobile" name="mobile" maxLength={20} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="user-role">Role</Label>
                  <Select id="user-role" name="role" required defaultValue="sales_executive">
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {humanize(role)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="user-password">Initial password</Label>
                  <Input
                    id="user-password"
                    type="password"
                    name="password"
                    required
                    minLength={12}
                    autoComplete="new-password"
                  />
                </div>
                <div className="flex items-end">
                  <SubmitButton size="sm" pendingLabel="Creating...">
                    Create account
                  </SubmitButton>
                </div>
              </form>
            </details>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        {users.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<UserCog aria-hidden className="size-4" />}
              title="No staff accounts"
              description="Invite your first team member to get started."
            />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead className="pr-5 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((member) => (
                <TableRow key={member.id}>
                  <TableCell className="pl-5">
                    <p className="font-medium">
                      {member.name}
                      {member.id === user.id ? (
                        <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">{member.email}</p>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{humanize(member.role)}</TableCell>
                  <TableCell>
                    <UserStatusBadge status={member.status} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(member.lastLoginAt)}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    {canManage ? (
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/admin/users/${member.id}`}>Manage</Link>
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
