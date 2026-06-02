// Small shared formatting helpers.

/** "just now" / "3h ago" / "2d ago" — compact relative time. */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 45) return "just now";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w ago`;
  return new Date(iso).toLocaleDateString();
}

/**
 * Bucket a list of ISO timestamps into a real per-day count series for the
 * last `days` days (oldest → newest). Used to drive KPI sparklines from
 * actual data rather than fabricated trends.
 */
export function dailyCounts(timestamps: string[], days = 7): number[] {
  const buckets = new Array(days).fill(0);
  const now = Date.now();
  const dayMs = 86_400_000;
  for (const ts of timestamps) {
    const t = new Date(ts).getTime();
    if (Number.isNaN(t)) continue;
    const ageDays = Math.floor((now - t) / dayMs);
    if (ageDays >= 0 && ageDays < days) {
      buckets[days - 1 - ageDays] += 1;
    }
  }
  return buckets;
}

/** Cumulative running total of a per-day series (for "total over time" sparklines). */
export function cumulative(series: number[], base = 0): number[] {
  let acc = base;
  return series.map((v) => (acc += v));
}
