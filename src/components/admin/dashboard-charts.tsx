"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DistributionPoint, PipelinePoint, TrendPoint } from "@/features/dashboard/dashboard.service";

const PALETTE = ["#0f766e", "#0ea5e9", "#f59e0b", "#8b5cf6", "#ef4444", "#10b981", "#64748b", "#ec4899"];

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
    <div className="flex h-full min-h-48 items-center justify-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}

export function EnquiriesTrendChart({ data }: { data: TrendPoint[] }) {
  if (data.every((point) => point.enquiries === 0)) {
    return <ChartEmpty label="No enquiries in the last 14 days" />;
  }
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="enquiries" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#0f766e" stopOpacity={0.35} />
            <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
        <XAxis dataKey="date" {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={tooltipStyle} />
        <Area
          type="monotone"
          dataKey="enquiries"
          stroke="#0f766e"
          strokeWidth={2}
          fill="url(#enquiries)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DistributionPieChart({
  data,
  emptyLabel = "No data yet",
}: {
  data: DistributionPoint[];
  emptyLabel?: string;
}) {
  if (data.length === 0) return <ChartEmpty label={emptyLabel} />;
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
          {data.map((entry, index) => (
            <Cell key={entry.name} fill={PALETTE[index % PALETTE.length]} />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function DistributionBarChart({
  data,
  emptyLabel = "No data yet",
  vertical = false,
}: {
  data: DistributionPoint[];
  emptyLabel?: string;
  vertical?: boolean;
}) {
  if (data.length === 0) return <ChartEmpty label={emptyLabel} />;
  const height = Math.max(220, data.length * 32);
  return (
    <ResponsiveContainer width="100%" height={vertical ? height : 260}>
      <BarChart
        data={data}
        layout={vertical ? "vertical" : "horizontal"}
        margin={{ top: 8, right: 12, left: vertical ? 20 : -20, bottom: 0 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
        {vertical ? (
          <>
            <XAxis type="number" allowDecimals={false} {...axisProps} />
            <YAxis type="category" dataKey="name" width={90} {...axisProps} />
          </>
        ) : (
          <>
            <XAxis dataKey="name" {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} />
          </>
        )}
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="value" fill="#0f766e" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function PipelineBarChart({ data }: { data: PipelinePoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 30 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
        <XAxis dataKey="label" angle={-25} textAnchor="end" interval={0} height={50} {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]}>
          {data.map((entry, index) => (
            <Cell
              key={entry.key}
              fill={
                entry.key === "converted"
                  ? "#10b981"
                  : entry.key === "not_interested" || entry.key === "invalid_number"
                    ? "#ef4444"
                    : PALETTE[index % PALETTE.length]
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
