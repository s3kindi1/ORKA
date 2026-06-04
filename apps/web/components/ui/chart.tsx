import * as React from "react";
import { cn } from "@/lib/utils";

export type ChartConfig = Record<
  string,
  {
    label: string;
    color?: string;
  }
>;

export function ChartContainer({
  config,
  className,
  children,
}: {
  config: ChartConfig;
  className?: string;
  children: React.ReactNode;
}) {
  const style = Object.fromEntries(
    Object.entries(config)
      .filter(([, value]) => value.color)
      .map(([key, value]) => [`--color-${key}`, value.color]),
  ) as React.CSSProperties;

  return (
    <div className={cn("relative", className)} style={style}>
      {children}
    </div>
  );
}

export function ChartLegend({
  config,
  keys,
  className,
}: {
  config: ChartConfig;
  keys: string[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-4 text-xs text-gray-500", className)}>
      {keys.map((key) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: config[key]?.color ?? "#9ca3af" }}
          />
          {config[key]?.label ?? key}
        </span>
      ))}
    </div>
  );
}

export function ChartTooltip({
  className,
  style,
  children,
}: {
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn("pointer-events-none absolute rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg", className)}
      style={style}
    >
      {children}
    </div>
  );
}
