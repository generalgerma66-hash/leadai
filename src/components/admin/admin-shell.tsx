"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  Columns3,
  FileText,
  Globe,
  Headphones,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  ScrollText,
  Search,
  UserCog,
  Users,
  X,
} from "lucide-react";

import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ToastFromSearchParams, ToastProvider } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { humanize, initials } from "@/lib/format";
import { logoutAction } from "@/features/auth/auth.actions";

type NavIcon =
  | "dashboard"
  | "leads"
  | "pipeline"
  | "followups"
  | "appointments"
  | "products"
  | "users"
  | "seo"
  | "blog"
  | "locations"
  | "analytics"
  | "audit";

const ICONS: Record<NavIcon, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  dashboard: LayoutDashboard,
  leads: Users,
  pipeline: Columns3,
  followups: CalendarClock,
  appointments: CalendarDays,
  products: Package,
  users: UserCog,
  seo: Globe,
  blog: FileText,
  locations: MapPin,
  analytics: BarChart3,
  audit: ScrollText,
};

export interface ShellNavItem {
  label: string;
  href: string;
  icon: NavIcon;
}

export interface ShellNavGroup {
  label: string;
  items: ShellNavItem[];
}

export interface ShellNotificationSummary {
  pendingCallbacks: number;
  overdueFollowups: number;
  todayFollowups: number;
}

export interface ShellUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

function resolveActiveHref(pathname: string, groups: ShellNavGroup[]): string | undefined {
  let best: string | undefined;
  for (const group of groups) {
    for (const item of group.items) {
      const matches = pathname === item.href || pathname.startsWith(`${item.href}/`);
      if (matches && (!best || item.href.length > best.length)) {
        best = item.href;
      }
    }
  }
  return best;
}

function SidebarContent({
  groups,
  pathname,
  onNavigate,
}: {
  groups: ShellNavGroup[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const activeHref = resolveActiveHref(pathname, groups);
  return (
    <div className="flex h-full flex-col gap-6">
      <div className="flex h-14 items-center gap-2.5 border-b px-5">
        <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white shadow-xs">
          <Headphones aria-hidden className="size-4" />
        </span>
        <div className="leading-tight">
          <p className="font-heading text-sm font-bold">HearLead AI</p>
          <p className="text-xs text-muted-foreground">Admin console</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-6">
        {groups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = ICONS[item.icon] ?? LayoutDashboard;
              const active = item.href === activeHref;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-teal-700/10 font-semibold text-teal-800 ring-1 ring-teal-700/15 dark:text-teal-300"
                      : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );
}

export function AdminShell({
  user,
  groups,
  notifications,
  children,
}: {
  user: ShellUser;
  groups: ShellNavGroup[];
  notifications: ShellNotificationSummary;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const totalNotifications =
    notifications.pendingCallbacks + notifications.overdueFollowups + notifications.todayFollowups;

  return (
    <ToastProvider>
      <div className="min-h-svh bg-muted/30">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r bg-sidebar text-sidebar-foreground lg:block">
          <SidebarContent groups={groups} pathname={pathname} />
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              aria-label="Close navigation"
              className="absolute inset-0 bg-black/50"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="relative h-full w-72 max-w-[85vw] border-r bg-sidebar text-sidebar-foreground">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute top-4 right-4 text-muted-foreground"
                aria-label="Close menu"
              >
                <X aria-hidden className="size-4" />
              </button>
              <SidebarContent
                groups={groups}
                pathname={pathname}
                onNavigate={() => setMobileOpen(false)}
              />
            </aside>
          </div>
        ) : null}

        <div className="lg:pl-64">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur sm:px-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu aria-hidden />
            </Button>

            <Breadcrumbs />

            <form action="/admin/leads" className="ml-auto hidden max-w-xs flex-1 sm:block">
              <div className="relative">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  name="q"
                  placeholder="Search name or phone"
                  className="h-8 pl-8"
                  aria-label="Search leads"
                />
              </div>
            </form>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                  <Bell aria-hidden />
                  {totalNotifications > 0 ? (
                    <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-teal-700 text-[10px] font-semibold text-white">
                      {totalNotifications > 9 ? "9+" : totalNotifications}
                    </span>
                  ) : null}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-64">
                <DropdownMenuLabel>Needs attention</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link href="/admin/follow-ups?tab=overdue" className="flex w-full items-center justify-between">
                    <span>Overdue follow-ups</span>
                    <span className="font-semibold">{notifications.overdueFollowups}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/admin/follow-ups?tab=today" className="flex w-full items-center justify-between">
                    <span>Today&apos;s callbacks</span>
                    <span className="font-semibold">{notifications.todayFollowups}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/admin/leads?status=callback_pending" className="flex w-full items-center justify-between">
                    <span>Pending callbacks</span>
                    <span className="font-semibold">{notifications.pendingCallbacks}</span>
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full py-1 pr-1 pl-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:pr-2"
                  aria-label="Open profile menu"
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-teal-700 text-xs font-semibold text-white">
                    {initials(user.name)}
                  </span>
                  <span className="hidden min-w-0 sm:block">
                    <span className="block max-w-32 truncate text-sm font-medium">{user.name}</span>
                    <span className="block text-xs text-muted-foreground">{humanize(user.role)}</span>
                  </span>
                  <ChevronDown aria-hidden className="hidden size-3.5 text-muted-foreground sm:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56">
                <DropdownMenuLabel>
                  <span className="block truncate text-sm text-foreground">{user.name}</span>
                  <span className="block truncate font-normal">{user.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/admin">Dashboard</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-muted"
                  >
                    <LogOut aria-hidden className="size-4" />
                    Sign out
                  </button>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>

          <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>
      <Suspense fallback={null}>
        <ToastFromSearchParams />
      </Suspense>
    </ToastProvider>
  );
}
