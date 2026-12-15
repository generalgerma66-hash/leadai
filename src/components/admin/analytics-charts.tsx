"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type AnalyticsChartDatum = Record<string, string | number | null | undefined>;

function toChartRecords<T extends object>(data: readonly T[]): AnalyticsChartDatum[] {
  return data.map((item) => ({ ...item }) as AnalyticsChartDatum);
}

export interface AnalyticsBarSeries {
  key: string;
  label: string;
  color?: string;
}

const PALETTE = ["#0f766e", "#0284c7", "#f59e0b", "#8b5cf6", "#ef4444", "#10b981", "#64748b", "#ec4899"];

const axisProps = {
  tick: { fontSize: 11, fill: "currentColor" },
  stroke: "currentColor",
  strokeOpacity: 0.25,
};

const tooltipStyle = {
  borderRadius: 8,
  border: "1px solid var(--border)",
  background: "var(--popover)",
  color: "var(--popover-foreground)",
  fontSize: 12,
};

function ChartEmpty({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-48 items-center justify-center px-4 text-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}

function truncate(value: unknown): string {
  const text = String(value ?? "");
  return text.length > 22 ? `${text.slice(0, 21)}…` : text;
}

export function AnalyticsTrendChart<T extends object>({
  data: rawData,
  emptyLabel = "No enquiries in the selected period",
}: {
  data: readonly T[];
  emptyLabel?: string;
}) {
  const data = toChartRecords(rawData);
  const hasData = data.some((point) => Number(point.enquiries ?? 0) > 0);
  if (!hasData) return <ChartEmpty label={emptyLabel} />;

  return (
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="analytics-enquiries" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#0f766e" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
        <XAxis dataKey="label" {...axisProps} minTickGap={24} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Area type="monotone" dataKey="enquiries" name="Enquiries" stroke="#0f766e" strokeWidth={2} fill="url(#analytics-enquiries)" />
        <Area type="monotone" dataKey="converted" name="Converted in cohort" stroke="#0284c7" strokeWidth={2} fill="#0284c7" fillOpacity={0.08} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function AnalyticsBarChart<T extends object>({
  data: rawData,
  series,
  categoryKey = "name",
  layout = "horizontal",
  emptyLabel = "No data for the selected filters",
  unit,
  height,
}: {
  data: readonly T[];
  series: AnalyticsBarSeries[];
  categoryKey?: string;
  layout?: "horizontal" | "vertical";
  emptyLabel?: string;
  unit?: string;
  height?: number;
}) {
  const data = toChartRecords(rawData);
  const hasData = data.some((point) => series.some((item) => Number(point[item.key] ?? 0) > 0));
  if (!hasData) return <ChartEmpty label={emptyLabel} />;

  const chartHeight = height ?? (layout === "vertical" ? Math.max(220, data.length * 36) : 280);

  return (
    <ResponsiveContainer width="100%" height={chartHeight}>
      <BarChart
        data={data}
        layout={layout === "vertical" ? "vertical" : "horizontal"}
        margin={{ top: 8, right: 12, left: layout === "vertical" ? 24 : -16, bottom: 0 }}
        barCategoryGap="22%"
      >
        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
        {layout === "vertical" ? (
          <>
            <XAxis type="number" allowDecimals={false} {...axisProps} tickFormatter={(value) => `${value}${unit ?? ""}`} />
            <YAxis type="category" dataKey={categoryKey} width={120} {...axisProps} tickFormatter={truncate} />
          </>
        ) : (
          <>
            <XAxis dataKey={categoryKey} {...axisProps} tickFormatter={truncate} />
            <YAxis allowDecimals={false} {...axisProps} />
          </>
        )}
        <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [`${value ?? 0}${unit ?? ""}`, name]} />
        {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 11 }} /> : null}
        {series.map((item, index) => (
          <Bar
            key={item.key}
            dataKey={item.key}
            name={item.label}
            fill={item.color ?? PALETTE[index % PALETTE.length]}
            radius={[4, 4, 0, 0]}
            maxBarSize={36}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
