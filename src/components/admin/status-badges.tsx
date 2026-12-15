import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

type BadgeTone = "default" | "secondary" | "outline" | "success" | "warning" | "danger" | "info";

const LEAD_STATUS_TONES: Record<string, BadgeTone> = {
  new: "info",
  callback_pending: "warning",
  contacted: "secondary",
  interested: "info",
  consultation_scheduled: "default",
  product_demonstration: "default",
  converted: "success",
  not_interested: "danger",
  invalid_number: "danger",
};

const PRIORITY_TONES: Record<string, BadgeTone> = {
  low: "outline",
  normal: "secondary",
  high: "warning",
  urgent: "danger",
};

const FOLLOWUP_STATUS_TONES: Record<string, BadgeTone> = {
  pending: "warning",
  completed: "success",
  cancelled: "secondary",
  missed: "danger",
};

const APPOINTMENT_STATUS_TONES: Record<string, BadgeTone> = {
  scheduled: "info",
  confirmed: "default",
  completed: "success",
  cancelled: "secondary",
  no_show: "danger",
  rescheduled: "warning",
};

const PRODUCT_STATUS_TONES: Record<string, BadgeTone> = {
  draft: "secondary",
  published: "success",
  inactive: "warning",
  archived: "danger",
};

const USER_STATUS_TONES: Record<string, BadgeTone> = {
  active: "success",
  suspended: "warning",
  disabled: "danger",
  invited: "info",
};

const KEYWORD_STATUS_TONES: Record<string, BadgeTone> = {
  idea: "secondary",
  approved: "info",
  in_progress: "warning",
  published: "success",
  monitoring: "default",
  archived: "outline",
};

const CONTENT_STATUS_TONES: Record<string, BadgeTone> = {
  draft: "secondary",
  in_review: "warning",
  professional_review: "info",
  approved: "default",
  scheduled: "info",
  published: "success",
  unpublished: "outline",
  archived: "danger",
};

export function LeadStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant={LEAD_STATUS_TONES[status] ?? "outline"} className={cn(className)}>
      {humanize(status)}
    </Badge>
  );
}

export function LeadPriorityBadge({ priority, className }: { priority: string; className?: string }) {
  return (
    <Badge variant={PRIORITY_TONES[priority] ?? "outline"} className={cn(className)}>
      {humanize(priority)}
    </Badge>
  );
}

export function FollowupStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant={FOLLOWUP_STATUS_TONES[status] ?? "outline"} className={cn(className)}>
      {humanize(status)}
    </Badge>
  );
}

export function AppointmentStatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <Badge variant={APPOINTMENT_STATUS_TONES[status] ?? "outline"} className={cn(className)}>
      {humanize(status)}
    </Badge>
  );
}

export function ProductStatusBadge({ status, className }: { status?: string; className?: string }) {
  const value = status ?? "draft";
  return (
    <Badge variant={PRODUCT_STATUS_TONES[value] ?? "outline"} className={cn(className)}>
      {humanize(value)}
    </Badge>
  );
}

export function UserStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant={USER_STATUS_TONES[status] ?? "outline"} className={cn(className)}>
      {humanize(status)}
    </Badge>
  );
}

export function KeywordStatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant={KEYWORD_STATUS_TONES[status] ?? "outline"} className={cn(className)}>
      {humanize(status)}
    </Badge>
  );
}

export function ContentStatusBadge({ status, className }: { status?: string; className?: string }) {
  const value = status || "draft";
  return (
    <Badge variant={CONTENT_STATUS_TONES[value] ?? "outline"} className={cn(className)}>
      {humanize(value)}
    </Badge>
  );
}
