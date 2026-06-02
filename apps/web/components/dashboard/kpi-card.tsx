"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";

// ── Sparkline ─────────────────────────────────────────────────────────
// Inline SVG sparkline rendered from a real numeric series (no fake data).
// Renders nothing if there isn't enough signal to be meaningful.

export function Sparkline({
  data,
  className = "",
  stroke = "currentColor",
}: {
  data: number[];
  className?: string;
  stroke?: string;
}) {
  if (data.length < 2) return null;

  const w = 96;
  const h = 28;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;

  // Map each point into the viewBox; flat series sit on the mid-line.
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - 2 - ((v - min) / range) * (h - 4);
    return [x, y] as const;
  });

  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `0,${h} ${line} ${w},${h}`;
  const gradId = `spark-${Math.random().toString(36).slice(2, 8)}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className={`h-7 w-24 ${className}`}
      aria-hidden
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.18" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#${gradId})`} />
      <polyline
        points={line}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

// ── Threshold ─────────────────────────────────────────────────────────

export type ThresholdLevel = "ok" | "warn" | "alert";

export interface KpiThreshold {
  warn: number; // value ≥ warn → amber
  alert: number; // value ≥ alert → red
}

function thresholdLevel(value: number, t?: KpiThreshold): ThresholdLevel {
  if (!t) return "ok";
  if (value >= t.alert) return "alert";
  if (value >= t.warn) return "warn";
  return "ok";
}

const LEVEL_RING: Record<ThresholdLevel, string> = {
  ok: "",
  warn: "ring-1 ring-amber-300",
  alert: "ring-1 ring-red-300",
};

const LEVEL_VALUE: Record<ThresholdLevel, string> = {
  ok: "text-gray-900",
  warn: "text-amber-600",
  alert: "text-red-600",
};

// ── KPI card ──────────────────────────────────────────────────────────

export interface KpiCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  color: string; // tailwind bg-* for the icon chip
  /** "+3 this week" style sub-label */
  delta?: { value: number; label: string } | null;
  /** real 7-point series for the sparkline */
  series?: number[];
  /** numeric value to evaluate thresholds against (defaults to `value` if numeric) */
  threshold?: KpiThreshold;
  /** drill-down route on click */
  href?: string;
  loading?: boolean;
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  color,
  delta,
  series,
  threshold,
  href,
  loading,
}: KpiCardProps) {
  if (loading) {
    return (
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <div className="h-3 w-24 animate-pulse rounded bg-gray-100" />
            <div className="h-8 w-16 animate-pulse rounded bg-gray-100" />
          </div>
          <div className="h-9 w-9 animate-pulse rounded-lg bg-gray-100" />
        </div>
        <div className="mt-3 h-7 w-full animate-pulse rounded bg-gray-50" />
      </div>
    );
  }

  const numeric = typeof value === "number" ? value : NaN;
  const level = thresholdLevel(numeric, threshold);

  const body = (
    <div
      className={`group relative rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-all ${LEVEL_RING[level]} ${href ? "cursor-pointer hover:border-violet-200 hover:shadow-md" : ""}`}
    >
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
            {label}
          </p>
          <p className={`mt-2 text-3xl font-bold tabular-nums ${LEVEL_VALUE[level]}`}>
            {value}
          </p>
          {delta && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-400">
              {delta.value > 0 ? (
                <ArrowUpRight size={12} className="text-emerald-500" />
              ) : delta.value < 0 ? (
                <ArrowDownRight size={12} className="text-rose-500" />
              ) : null}
              <span className={delta.value > 0 ? "text-emerald-600" : delta.value < 0 ? "text-rose-600" : ""}>
                {delta.value > 0 ? `+${delta.value}` : delta.value}
              </span>
              <span>{delta.label}</span>
            </p>
          )}
        </div>
        <div className={`shrink-0 rounded-lg p-2.5 ${color}`}>
          <Icon size={17} className="text-white" />
        </div>
      </div>

      {series && series.length >= 2 && (
        <div
          className={`mt-3 ${
            level === "alert"
              ? "text-red-400"
              : level === "warn"
                ? "text-amber-400"
                : "text-violet-400"
          }`}
        >
          <Sparkline data={series} />
        </div>
      )}
    </div>
  );

  return href ? <Link href={href}>{body}</Link> : body;
}
