import type { Metadata } from "next";

import { AdminShell, type ShellNavGroup } from "@/components/admin/admin-shell";
import { adminNavigation } from "@/config/admin-nav";
import { can } from "@/lib/auth/guards";
import { getNotificationSummary } from "@/features/dashboard/dashboard.service";
import { requireAdminUser } from "@/features/auth/session.server";

export const instant = false;

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | HearLead AI Admin" },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdminUser();
  const notifications = await getNotificationSummary(user);

  const groups: ShellNavGroup[] = adminNavigation
    .map((group) => ({
      label: group.label,
      items: group.items
        .filter((item) => can(user, item.permission))
        .map((item) => ({ label: item.label, href: item.href, icon: item.icon })),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <AdminShell
      user={{ id: user.id, name: user.name, email: user.email, role: user.role }}
      groups={groups}
      notifications={notifications}
    >
      {children}
    </AdminShell>
  );
}
