"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartArea, ChartColumn } from "@/components/icons";
import { UserAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export interface TrendPoint {
  date: string;
  completed: number;
  created: number;
}

export interface StatusPoint {
  name: string;
  value: number;
  color: string;
}

export interface PriorityPoint {
  name: string;
  value: number;
  open: number;
  color: string;
}

export interface WorkloadMember {
  id: string;
  name: string;
  designation: string;
  department: string;
  avatarUrl: string | null;
  total: number;
  active: number;
  done: number;
  overdue: number;
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

function GlassChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="dm-card min-w-[144px] rounded-2xl border border-[#D5DCE6] bg-white/95 px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md dark:border-white/[0.10] dark:bg-[#14161B]/95">
      {label && (
        <p className="mb-1.5 text-[11px] font-semibold text-[#20232B] dark:text-[#F1F3F7]">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 text-[11.5px]"
          >
            <span className="flex items-center gap-2 text-[#525866] dark:text-[#9CA3B2]">
              <span
                className="h-2.5 w-1 rounded-full"
                style={{ backgroundColor: entry.color || "#E29763" }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
              {entry.value ?? 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Interactive Task Throughput & Velocity Chart
 * Clean open-air summary figures + 7D/14D toggle + smooth Area / Bar switcher.
 */
export function TaskActivityChart({
  data,
  data14Days,
}: {
  data: TrendPoint[];
  data14Days?: TrendPoint[];
}) {
  const [range, setRange] = useState<"7d" | "14d">("7d");
  const [chartMode, setChartMode] = useState<"area" | "bar">("area");

  const activeData = useMemo(() => {
    if (range === "14d" && data14Days && data14Days.length > 0) {
      return data14Days;
    }
    return data;
  }, [range, data, data14Days]);

  const totals = useMemo(() => {
    const created = activeData.reduce((s, d) => s + d.created, 0);
    const completed = activeData.reduce((s, d) => s + d.completed, 0);
    const maxVal = Math.max(
      ...activeData.map((d) => Math.max(d.created, d.completed)),
      0
    );
    return { created, completed, maxVal, net: completed - created };
  }, [activeData]);

  const yDomainMax = Math.max(totals.maxVal + 1, 3);

  return (
    <div className="space-y-4">
      {/* Open-Air Summary Figures + Compact Controls (no bordered stat pills or dots) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-2.5">
            <span className="h-7 w-1 rounded-full bg-[#E29763]" />
            <div>
              <p className="text-[11px] font-medium text-[#737987] dark:text-[#8E95A4] leading-none">
                Created
              </p>
              <p className="mt-1 text-[17px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {totals.created}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="h-7 w-1 rounded-full bg-[#22C55E]" />
            <div>
              <p className="text-[11px] font-medium text-[#737987] dark:text-[#8E95A4] leading-none">
                Completed
              </p>
              <p className="mt-1 text-[17px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {totals.completed}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2.5">
            <span className="h-7 w-px bg-[#EAECF0] dark:bg-white/[0.08]" />
            <div>
              <p className="text-[11px] font-medium text-[#737987] dark:text-[#8E95A4] leading-none">
                Net Pace
              </p>
              <p
                className={cn(
                  "mt-1 text-[17px] font-bold leading-none tabular-nums",
                  totals.net > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : totals.net < 0
                    ? "text-[#B55E27] dark:text-[#E8A677]"
                    : "text-[#737987] dark:text-[#989EAA]"
                )}
              >
                {totals.net > 0 ? `+${totals.net}` : totals.net}
              </p>
            </div>
          </div>
        </div>

        {/* Range & Mode Toggles */}
        <div className="flex items-center gap-2">
          {data14Days && data14Days.length > 7 && (
            <div className="dm-well inline-flex items-center rounded-full border border-[#EAECF0] bg-[#EEF1F6] p-0.5 text-[11px] dark:border-white/[0.07]">
              {(["7d", "14d"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={cn(
                    "rounded-full px-2.5 py-1 font-medium transition-all uppercase",
                    range === r
                      ? "dm-pill text-[#20232B] dark:text-[#F4F6FA]"
                      : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:text-[#ECEEF2]"
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          )}

          <div className="dm-well inline-flex items-center rounded-full border border-[#EAECF0] bg-[#EEF1F6] p-0.5 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => setChartMode("area")}
              aria-label="Smooth area chart"
              title="Area trend"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition-all",
                chartMode === "area"
                  ? "dm-pill text-[#B55E27] dark:text-[#E8A677]"
                  : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:text-[#ECEEF2]"
              )}
            >
              <ChartArea className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setChartMode("bar")}
              aria-label="Bar comparison chart"
              title="Bar comparison"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition-all",
                chartMode === "bar"
                  ? "dm-pill text-[#B55E27] dark:text-[#E8A677]"
                  : "text-[#737987] hover:text-[#20232B] dark:text-[#8B919E] dark:hover:text-[#ECEEF2]"
              )}
            >
              <ChartColumn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Chart Viewport */}
      <div className="h-[235px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartMode === "area" ? (
            <AreaChart
              data={activeData}
              margin={{ top: 10, right: 12, left: -24, bottom: 0 }}
            >
              <defs>
                <linearGradient id="overviewCreatedFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E29763" stopOpacity={0.34} />
                  <stop offset="85%" stopColor="#E29763" stopOpacity={0.04} />
                  <stop offset="100%" stopColor="#E29763" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="overviewCompletedFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22C55E" stopOpacity={0.32} />
                  <stop offset="85%" stopColor="#22C55E" stopOpacity={0.04} />
                  <stop offset="100%" stopColor="#22C55E" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 5"
                vertical={false}
                stroke="rgba(148, 163, 184, 0.16)"
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                interval={range === "14d" ? 1 : 0}
                tick={{ fontSize: 11, fill: "#7C8494" }}
                dy={6}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, yDomainMax]}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "#7C8494" }}
              />
              <Tooltip
                cursor={{
                  stroke: "rgba(226, 151, 99, 0.35)",
                  strokeWidth: 1.5,
                  strokeDasharray: "4 4",
                }}
                content={<GlassChartTooltip />}
              />
              <Area
                type="monotone"
                dataKey="created"
                name="Created"
                stroke="#E29763"
                strokeWidth={2.5}
                fill="url(#overviewCreatedFill)"
                dot={false}
                activeDot={{
                  r: 5,
                  fill: "#E29763",
                  stroke: "rgba(226, 151, 99, 0.35)",
                  strokeWidth: 5,
                }}
              />
              <Area
                type="monotone"
                dataKey="completed"
                name="Completed"
                stroke="#22C55E"
                strokeWidth={2.5}
                fill="url(#overviewCompletedFill)"
                dot={false}
                activeDot={{
                  r: 5,
                  fill: "#22C55E",
                  stroke: "rgba(34, 197, 94, 0.35)",
                  strokeWidth: 5,
                }}
              />
            </AreaChart>
          ) : (
            <BarChart
              data={activeData}
              margin={{ top: 10, right: 12, left: -24, bottom: 0 }}
              barGap={5}
            >
              <defs>
                <linearGradient id="overviewCreatedBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E9A878" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#B55E27" stopOpacity={0.7} />
                </linearGradient>
                <linearGradient id="overviewCompletedBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#16A34A" stopOpacity={0.72} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 5"
                vertical={false}
                stroke="rgba(148, 163, 184, 0.16)"
              />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                interval={range === "14d" ? 1 : 0}
                tick={{ fontSize: 11, fill: "#7C8494" }}
                dy={6}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, yDomainMax]}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: "#7C8494" }}
              />
              <Tooltip
                cursor={{ fill: "rgba(226, 151, 99, 0.08)", radius: 10 }}
                content={<GlassChartTooltip />}
              />
              <Bar
                dataKey="created"
                name="Created"
                fill="url(#overviewCreatedBar)"
                radius={[8, 8, 3, 3]}
                maxBarSize={range === "14d" ? 14 : 22}
              />
              <Bar
                dataKey="completed"
                name="Completed"
                fill="url(#overviewCompletedBar)"
                radius={[8, 8, 3, 3]}
                maxBarSize={range === "14d" ? 14 : 22}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Clean Workflow Stage Donut + Proportional Progress Breakdown (zero dots / zero box clutter)
 */
export function TaskStatusDonut({ data }: { data: StatusPoint[] }) {
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const activeSlices = useMemo(
    () => data.filter((d) => d.value > 0),
    [data]
  );

  const hoveredItem = hoveredName
    ? data.find((d) => d.name === hoveredName) ?? null
    : null;

  const pieData =
    total > 0
      ? activeSlices
      : [{ name: "No tasks", value: 1, color: "rgba(148, 163, 184, 0.25)" }];

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      {/* Smooth Radial Donut */}
      <div className="relative h-[180px] w-[180px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              startAngle={90}
              endAngle={-270}
              innerRadius={58}
              outerRadius={78}
              cornerRadius={activeSlices.length > 1 ? 8 : 0}
              paddingAngle={activeSlices.length > 1 ? 4 : 0}
              strokeWidth={0}
              onMouseEnter={(_, idx) => {
                if (total > 0 && pieData[idx]) {
                  setHoveredName(pieData[idx].name);
                }
              }}
              onMouseLeave={() => setHoveredName(null)}
            >
              {pieData.map((entry, idx) => {
                const isDimmed =
                  hoveredName !== null && hoveredName !== entry.name;
                return (
                  <Cell
                    key={idx}
                    fill={entry.color}
                    fillOpacity={isDimmed ? 0.3 : 1}
                    style={{
                      transition: "fill-opacity 180ms ease",
                      cursor: total > 0 ? "pointer" : "default",
                    }}
                  />
                );
              })}
            </Pie>
          </PieChart>
        </ResponsiveContainer>

        {/* Center Readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          {hoveredItem ? (
            <>
              <span className="text-[22px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {total > 0 ? Math.round((hoveredItem.value / total) * 100) : 0}%
              </span>
              <span className="mt-1 text-xs font-medium text-[#737987] dark:text-[#989EAA] truncate max-w-[92px]">
                {hoveredItem.name}
              </span>
            </>
          ) : (
            <>
              <span className="text-[26px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {total}
              </span>
              <span className="mt-1 text-xs font-medium text-[#737987] dark:text-[#989EAA]">
                {total === 1 ? "Task" : "Tasks"}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Open-Air Stage Breakdown Rows (color communicated by proportional bars, no dots) */}
      <div className="flex-1 w-full space-y-3">
        {data.map((item) => {
          const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
          const isDimmed = hoveredName !== null && hoveredName !== item.name;
          return (
            <div
              key={item.name}
              onMouseEnter={() => setHoveredName(item.name)}
              onMouseLeave={() => setHoveredName(null)}
              className={cn(
                "transition-opacity duration-150 cursor-default",
                isDimmed ? "opacity-45" : "opacity-100"
              )}
            >
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-medium text-[#374151] dark:text-[#D5DAE4]">
                  {item.name}
                </span>
                <div className="flex items-baseline gap-2.5 shrink-0 tabular-nums">
                  <span className="font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                    {item.value}
                  </span>
                  <span className="w-8 text-right text-[11px] text-[#737987] dark:text-[#8E95A4]">
                    {pct}%
                  </span>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6EBF2] dark:bg-white/[0.06]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${pct > 0 ? Math.max(pct, 6) : 0}%`,
                    backgroundColor: item.color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Apple Activity-Style 3-Ring Delivery Health Gauge + Open-Air Priority Mix
 */
export function DeliveryHealthGauge({
  completionRate,
  onTimeRate,
  momentumRate,
  priorities,
}: {
  completionRate: number;
  onTimeRate: number;
  momentumRate: number;
  priorities: PriorityPoint[];
}) {
  const [activeRing, setActiveRing] = useState<string | null>(null);

  const rings = [
    {
      id: "completion",
      label: "Completion",
      sub: "Done tasks",
      value: completionRate,
      radius: 66,
      color: "#22C55E",
      track: "rgba(34, 197, 94, 0.14)",
    },
    {
      id: "ontime",
      label: "On-Time",
      sub: "Not overdue",
      value: onTimeRate,
      radius: 50,
      color: "#E29763",
      track: "rgba(226, 151, 99, 0.16)",
    },
    {
      id: "momentum",
      label: "Momentum",
      sub: "Active flow",
      value: momentumRate,
      radius: 34,
      color: "#3B82F6",
      track: "rgba(59, 130, 246, 0.16)",
    },
  ];

  const totalPriority = priorities.reduce((s, p) => s + p.value, 0);
  const focusedRing = rings.find((r) => r.id === activeRing) ?? rings[1];

  return (
    <div className="space-y-5">
      {/* Concentric 3-Ring Gauge + Open-Air Legend (thin vertical accent lines, no dots/boxes) */}
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <div className="relative h-[160px] w-[160px] shrink-0">
          <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
            {rings.map((ring) => {
              const circumference = 2 * Math.PI * ring.radius;
              const clamped = Math.max(0, Math.min(100, ring.value));
              const dashOffset =
                circumference - (clamped / 100) * circumference;
              const dimmed = activeRing !== null && activeRing !== ring.id;
              return (
                <g
                  key={ring.id}
                  onMouseEnter={() => setActiveRing(ring.id)}
                  onMouseLeave={() => setActiveRing(null)}
                  className="cursor-pointer"
                  style={{
                    opacity: dimmed ? 0.35 : 1,
                    transition: "opacity 180ms ease",
                  }}
                >
                  <circle
                    cx="80"
                    cy="80"
                    r={ring.radius}
                    fill="none"
                    stroke={ring.track}
                    strokeWidth="10"
                  />
                  <circle
                    cx="80"
                    cy="80"
                    r={ring.radius}
                    fill="none"
                    stroke={ring.color}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={
                      clamped === 0 ? circumference - 2 : dashOffset
                    }
                    style={{
                      transition:
                        "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  />
                </g>
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-lg font-bold tabular-nums leading-none text-[#20232B] dark:text-[#F4F6FA]">
              {focusedRing.value}%
            </span>
          </div>
        </div>

        <div className="flex-1 w-full space-y-3">
          {rings.map((ring) => {
            const dimmed = activeRing !== null && activeRing !== ring.id;
            return (
              <div
                key={ring.id}
                onMouseEnter={() => setActiveRing(ring.id)}
                onMouseLeave={() => setActiveRing(null)}
                className={cn(
                  "flex items-center justify-between transition-opacity duration-150 cursor-default",
                  dimmed ? "opacity-45" : "opacity-100"
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-7 w-1 shrink-0 rounded-full"
                    style={{ backgroundColor: ring.color }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#20232B] dark:text-[#ECEEF2] leading-tight">
                      {ring.label}
                    </p>
                    <p className="text-[11px] text-[#737987] dark:text-[#8E95A4] leading-tight mt-0.5">
                      {ring.sub}
                    </p>
                  </div>
                </div>
                <span className="text-[15px] font-bold tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                  {ring.value}%
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Priority Mix — Clean Segmented Bar + Open-Air Figures (zero pill boxes or dots) */}
      <div className="border-t border-[#EAECF0] pt-4 dark:border-white/[0.07]">
        <div className="mb-2.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-[#20232B] dark:text-[#ECEEF2]">
            Priority Mix
          </span>
          <span className="text-[11px] text-[#737987] dark:text-[#8E95A4] tabular-nums">
            {totalPriority} total
          </span>
        </div>

        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#E6EBF2] dark:bg-white/[0.06] gap-0.5">
          {priorities.map((p) => {
            const pct = totalPriority > 0 ? (p.value / totalPriority) * 100 : 0;
            if (pct <= 0) return null;
            return (
              <div
                key={p.name}
                title={`${p.name}: ${p.value} (${p.open} open)`}
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  backgroundColor: p.color,
                }}
              />
            );
          })}
        </div>

        <div className="mt-3.5 grid grid-cols-4 gap-3">
          {priorities.map((p) => (
            <div key={p.name} className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="h-3 w-0.5 rounded-full shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <span className="truncate text-[11px] text-[#737987] dark:text-[#8E95A4]">
                  {p.name}
                </span>
              </div>
              <p className="mt-1 pl-2 text-[15px] font-bold leading-none tabular-nums text-[#20232B] dark:text-[#F4F6FA]">
                {p.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Visual Stacked Team Workload Bars (clean open-air rows, mini bar legend, zero dot spam)
 */
export function TeamWorkloadChart({ members }: { members: WorkloadMember[] }) {
  if (members.length === 0) {
    return (
      <p className="px-5 py-10 text-center text-xs text-[#737987]">
        No team workload data yet.
      </p>
    );
  }

  const maxTotal = Math.max(...members.map((m) => m.total), 1);

  return (
    <div className="space-y-4 px-5 py-4">
      {/* Subtle Bar Legend */}
      <div className="flex items-center justify-end gap-4 text-[11px] text-[#737987] dark:text-[#8E95A4]">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-[#22C55E]" />
          Done
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-[#E29763]" />
          Active
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-[#EF4444]" />
          Overdue
        </span>
      </div>

      <div className="divide-y divide-[#EAECF0]/70 dark:divide-white/[0.05]">
        {members.map((member) => {
          const onTimeActive = Math.max(0, member.active - member.overdue);
          const doneW = (member.done / maxTotal) * 100;
          const activeW = (onTimeActive / maxTotal) * 100;
          const overdueW = (member.overdue / maxTotal) * 100;

          return (
            <div
              key={member.id}
              className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0"
            >
              <UserAvatar
                name={member.name}
                avatarUrl={member.avatarUrl}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <p className="truncate text-[13px] font-medium text-[#20232B] dark:text-[#ECEEF2]">
                      {member.name}
                    </p>
                    <span className="hidden sm:inline truncate text-[11px] text-[#737987] dark:text-[#8E95A4]">
                      {member.department}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 text-[11.5px] shrink-0 tabular-nums">
                    <span className="font-semibold text-[#20232B] dark:text-[#F4F6FA]">
                      {member.total} {member.total === 1 ? "task" : "tasks"}
                    </span>
                    {member.overdue > 0 && (
                      <span className="font-medium text-[#EF4444]">
                        {member.overdue} late
                      </span>
                    )}
                  </div>
                </div>

                {/* Stacked Bar */}
                <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-[#E6EBF2] dark:bg-white/[0.06] gap-0.5">
                  {member.done > 0 && (
                    <div
                      title={`${member.done} done`}
                      className="h-full rounded-full bg-[#22C55E] transition-all duration-500"
                      style={{ width: `${Math.max(doneW, 5)}%` }}
                    />
                  )}
                  {onTimeActive > 0 && (
                    <div
                      title={`${onTimeActive} active`}
                      className="h-full rounded-full bg-[#E29763] transition-all duration-500"
                      style={{ width: `${Math.max(activeW, 5)}%` }}
                    />
                  )}
                  {member.overdue > 0 && (
                    <div
                      title={`${member.overdue} overdue`}
                      className="h-full rounded-full bg-[#EF4444] transition-all duration-500"
                      style={{ width: `${Math.max(overdueW, 5)}%` }}
                    />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
