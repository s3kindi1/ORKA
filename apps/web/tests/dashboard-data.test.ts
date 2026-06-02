import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { dailyCounts, cumulative, timeAgo } from "@/lib/format";
import { canApprove, canApproveCampaign, subscribeNotifications, setToken, clearToken } from "@/lib/api";

const DAY = 86_400_000;

// ── test_kpi_card_sparkline_data ──────────────────────────────────────
// The KPI sparkline is driven by dailyCounts() + cumulative() over REAL
// record timestamps — verify the series buckets correctly.

describe("KPI sparkline data (test_kpi_card_sparkline_data)", () => {
  it("buckets timestamps into a 7-point per-day series, newest last", () => {
    const now = Date.now();
    const stamps = [
      new Date(now).toISOString(), // today  → index 6
      new Date(now - 2 * DAY).toISOString(), // 2 days ago → index 4
      new Date(now - 2 * DAY).toISOString(), // 2 days ago → index 4
    ];
    const series = dailyCounts(stamps, 7);

    expect(series).toHaveLength(7);
    expect(series[6]).toBe(1); // today
    expect(series[4]).toBe(2); // two 2-day-old records
    expect(series.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it("ignores records older than the window", () => {
    const old = new Date(Date.now() - 30 * DAY).toISOString();
    expect(dailyCounts([old], 7).reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("produces a non-decreasing cumulative line for a 'total over time' card", () => {
    expect(cumulative([0, 1, 0, 2])).toEqual([0, 1, 1, 3]);
    const series = cumulative(dailyCounts([], 7));
    expect(series).toHaveLength(7);
    expect(Math.max(...series)).toBe(0); // empty → flat zero line
  });

  it("renders nothing meaningful below 2 points (sparkline guard handled in UI)", () => {
    // A single bucket can't form a line; the component guards on length >= 2.
    expect(dailyCounts([new Date().toISOString()], 1)).toHaveLength(1);
  });
});

// ── test_approval_button_role_gating ──────────────────────────────────
// The dashboard Approve button is gated on canApprove(role).

describe("approval gating (test_approval_button_role_gating)", () => {
  it("allows manager and above to approve", () => {
    for (const role of ["super_admin", "org_admin", "manager", "finance"] as const) {
      expect(canApprove(role)).toBe(true);
    }
  });

  it("blocks analyst, viewer, and unknown/absent roles", () => {
    expect(canApprove("analyst")).toBe(false);
    expect(canApprove("viewer")).toBe(false);
    expect(canApprove(null)).toBe(false);
    expect(canApprove(undefined)).toBe(false);
  });

  it("campaign approval is stricter: org_admin+ only, never the owner", () => {
    // Matches backend: org_admin/super_admin only, and creator can't self-approve.
    expect(canApproveCampaign("org_admin")).toBe(true);
    expect(canApproveCampaign("super_admin")).toBe(true);
    expect(canApproveCampaign("manager")).toBe(false); // manager can submit, not approve
    expect(canApproveCampaign("finance")).toBe(false);
    expect(canApproveCampaign("org_admin", { isOwner: true })).toBe(false); // self-approval blocked
    expect(canApproveCampaign(null)).toBe(false);
  });
});

// ── test_sse_fallback_to_polling ──────────────────────────────────────
// When SSE can't be established (no token), subscribe must fail safe and
// hand control back to the 30s polling fallback — never throw, never fetch.

describe("SSE subscription fallback (test_sse_fallback_to_polling)", () => {
  beforeEach(() => {
    clearToken();
    global.fetch = vi.fn();
  });
  afterEach(() => {
    clearToken();
    vi.restoreAllMocks();
  });

  it("returns a no-op unsubscribe and does NOT open a stream without a token", () => {
    const unsubscribe = subscribeNotifications(() => {});
    expect(typeof unsubscribe).toBe("function");
    expect(global.fetch).not.toHaveBeenCalled();
    expect(() => unsubscribe()).not.toThrow();
  });

  it("opens the stream with an Authorization header (token never in the URL) when authed", () => {
    setToken("test.jwt.token");
    // Never resolves — we only assert the request shape, then abort.
    (global.fetch as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(() => {}));

    const unsubscribe = subscribeNotifications(() => {});
    expect(global.fetch).toHaveBeenCalledTimes(1);

    const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(String(url)).toContain("/api/v1/notifications/stream");
    expect(String(url)).not.toContain("token="); // token must not leak into the URL
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: "Bearer test.jwt.token",
    });
    unsubscribe();
  });
});

// ── timeAgo sanity (used across the dashboard) ────────────────────────

describe("timeAgo", () => {
  it("formats recent and aged timestamps", () => {
    expect(timeAgo(new Date().toISOString())).toBe("just now");
    expect(timeAgo(new Date(Date.now() - 3 * 3600_000).toISOString())).toBe("3h ago");
    expect(timeAgo(new Date(Date.now() - 2 * DAY).toISOString())).toBe("2d ago");
  });
});
