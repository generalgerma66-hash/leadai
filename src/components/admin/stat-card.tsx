import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  suffix,
  hint,
  tone = "default",
}: {
  label: string;
  value: number | string;
  suffix?: string;
  hint?: string;
  tone?: "default" | "teal" | "amber" | "emerald" | "sky";
}) {
  const tones = {
    default: "text-foreground",
    teal: "text-teal-700 dark:text-teal-300",
    amber: "text-amber-600 dark:text-amber-400",
    emerald: "text-emerald-600 dark:text-emerald-400",
    sky: "text-sky-600 dark:text-sky-400",
  };

  return (
    <Card>
      <CardContent className="space-y-1 p-5">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
        <p className={cn("text-2xl font-semibold tabular-nums", tones[tone])}>
          {value}
          {suffix ? <span className="ml-0.5 text-base font-medium">{suffix}</span> : null}
        </p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardContent>
    </Card>
  );
}
