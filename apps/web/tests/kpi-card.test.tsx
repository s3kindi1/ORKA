import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Clock } from "lucide-react";
import { KpiCard } from "@/components/dashboard/kpi-card";

// Render next/link as a plain anchor so we can assert the drill-down href.
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

// ── test_kpi_card_drill_down_routing ──────────────────────────────────

describe("KPI card drill-down (test_kpi_card_drill_down_routing)", () => {
  it("links the card to its drill-down route when href is provided", () => {
    render(
      <KpiCard
        label="Pending Approval"
        value={1}
        icon={Clock}
        color="bg-amber-500"
        href="/campaigns?status=pending_approval"
      />,
    );
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/campaigns?status=pending_approval");
    expect(screen.getByText("Pending Approval")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("renders as a non-clickable card when no href is given", () => {
    render(<KpiCard label="Influencers" value={0} icon={Clock} color="bg-sky-500" />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows a loading skeleton (no value) while loading", () => {
    render(<KpiCard label="Total" value="—" icon={Clock} color="bg-violet-500" loading />);
    expect(screen.queryByText("Total")).toBeNull();
  });

  it("applies the alert threshold colour once the value crosses the limit", () => {
    const { container } = render(
      <KpiCard
        label="Unread Alerts"
        value={12}
        icon={Clock}
        color="bg-rose-500"
        threshold={{ warn: 5, alert: 10 }}
      />,
    );
    // value 12 ≥ alert(10) → red value text
    expect(container.querySelector(".text-red-600")).not.toBeNull();
  });
});
