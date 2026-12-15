import type { Permission } from "@/config/permissions";

/**
 * Admin navigation. Each item declares the permission that is required to see
 * and use the section. The server enforces the same permission in the page and
 * service layer; this list only controls what is shown.
 */

export interface AdminNavItem {
  label: string;
  href: string;
  icon:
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
  permission: Permission;
}

export interface AdminNavGroup {
  label: string;
  items: AdminNavItem[];
}

export const adminNavigation: AdminNavGroup[] = [
  {
    label: "CRM",
    items: [
      { label: "Dashboard", href: "/admin", icon: "dashboard", permission: "leads:read" },
      { label: "Leads", href: "/admin/leads", icon: "leads", permission: "leads:read" },
      { label: "Pipeline", href: "/admin/pipeline", icon: "pipeline", permission: "pipeline:read" },
      {
        label: "Follow-ups",
        href: "/admin/follow-ups",
        icon: "followups",
        permission: "followups:read",
      },
      {
        label: "Appointments",
        href: "/admin/appointments",
        icon: "appointments",
        permission: "appointments:read",
      },
      {
        label: "Analytics",
        href: "/admin/analytics",
        icon: "analytics",
        permission: "analytics:read",
      },
    ],
  },
  {
    label: "Catalogue",
    items: [
      {
        label: "Products",
        href: "/admin/content/products",
        icon: "products",
        permission: "products:read",
      },
      {
        label: "Blog",
        href: "/admin/content/blog",
        icon: "blog",
        permission: "blog:read",
      },
      {
        label: "Locations",
        href: "/admin/content/locations",
        icon: "locations",
        permission: "locations:read",
      },
    ],
  },
  {
    label: "SEO",
    items: [
      { label: "SEO overview", href: "/admin/seo", icon: "seo", permission: "seo:read" },
      {
        label: "Keywords",
        href: "/admin/seo/keywords",
        icon: "seo",
        permission: "keywords:read",
      },
      {
        label: "Redirects",
        href: "/admin/seo/redirects",
        icon: "seo",
        permission: "seo:read",
      },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Audit logs", href: "/admin/audit-logs", icon: "audit", permission: "audit:read" },
      { label: "Users", href: "/admin/users", icon: "users", permission: "users:read" },
    ],
  },
];

export const ADMIN_ROUTE_LABELS: Record<string, string> = {
  admin: "Admin",
  leads: "Leads",
  pipeline: "Pipeline",
  "follow-ups": "Follow-ups",
  appointments: "Appointments",
  content: "Content",
  products: "Products",
  users: "Users",
  seo: "SEO",
  keywords: "Keywords",
  redirects: "Redirects",
  blog: "Blog",
  locations: "Locations",
  analytics: "Analytics",
  "audit-logs": "Audit logs",
};
