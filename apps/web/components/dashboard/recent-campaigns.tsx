"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Megaphone, Check, Clock, CheckCircle2 } from "lucide-react";
import {
  listCampaigns, listBudgets, transitionCampaign, getMe, canApproveCampaign,
  type Campaign, type Budget,
} from "@/lib/api";
import { timeAgo } from "@/lib/format";

const STATUS_BADGE: Record<Campaign["status"], string> = {
  draft: "bg-gray-100 text-gray-600",
  pending_approval: "bg-amber-100 text-amber-700",
  approved: "bg-violet-100 text-violet-700",
  live: "bg-emerald-100 text-emerald-700",
  completed: "bg-gray-100 text-gray-500",
};

// Budget bar colour by spend %: green < 70, amber 70–90, red > 90.
function spendColor(pct: number): string {
  if (pct > 90) return "bg-red-500";
  if (pct >= 70) return "bg-amber-400";
  return "bg-emerald-500";
}

interface BudgetRollup {
  total: number;
  spent: number;
  currency: string;
}

function rollupBudgets(budgets: Budget[]): Map<string, BudgetRollup> {
  const m = new Map<string, BudgetRollup>();
  for (const b of budgets) {
    if (!b.campaign_id) continue;
    const cur = m.get(b.campaign_id) ?? { total: 0, spent: 0, currency: b.currency };
    cur.total += Number(b.total_amount) || 0;
    cur.spent += Number(b.actual_spend) || 0;
    m.set(b.campaign_id, cur);
  }
  return m;
}

// ── Row ───────────────────────────────────────────────────────────────

function CampaignRow({
  c,
  budget,
  canUserApprove,
  onApprove,
  approving,
}: {
  c: Campaign;
  budget: BudgetRollup | undefined;
  canUserApprove: boolean;
  onApprove: (c: Campaign) => void;
  approving: boolean;
}) {
  const spentPct = budget && budget.total > 0 ? Math.min(100, (budget.spent / budget.total) * 100) : 0;

  return (
    <div className="px-5 py-3.5 transition-colors hover:bg-gray-50">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/campaigns/${c.id}`} className="truncate text-sm font-medium text-gray-900 hover:text-violet-600">
            {c.name}
          </Link>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-400">
            <span>Updated {timeAgo(c.updated_at)}</span>
            {c.status === "pending_approval" && (
              <span className="inline-flex items-center gap-1 text-amber-600">
                <Clock size={10} /> Awaiting approval
              </span>
            )}
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize transition-colors ${STATUS_BADGE[c.status]}`}>
          {c.status.replace("_", " ")}
        </span>
      </div>

      {/* Budget progress */}
      {budget && budget.total > 0 && (
        <div className="mt-2.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className={`h-full rounded-full transition-all ${spendColor(spentPct)}`}
              style={{ width: `${spentPct}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-gray-400">
            {budget.currency} {budget.spent.toLocaleString()} spent of {budget.total.toLocaleString()}
            <span className="ml-1 font-medium text-gray-500">({spentPct.toFixed(0)}%)</span>
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="mt-2.5 flex items-center gap-2">
        {c.status === "pending_approval" && canUserApprove && (
          <button
            onClick={() => onApprove(c)}
            disabled={approving}
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50 transition-colors"
          >
            <Check size={11} /> Approve
          </button>
        )}
        <Link
          href={`/campaigns/${c.id}`}
          className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors"
        >
          View details
        </Link>
      </div>
    </div>
  );
}

// ── Panel ─────────────────────────────────────────────────────────────

export function RecentCampaigns({ limit = 5 }: { limit?: number }) {
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);

  const { data: campaigns, isLoading } = useQuery({
    queryKey: ["campaigns"],
    queryFn: () => listCampaigns(),
    refetchInterval: 30_000,
  });
  const { data: budgets } = useQuery({ queryKey: ["budgets"], queryFn: () => listBudgets() });
  const { data: me } = useQuery({ queryKey: ["me"], queryFn: getMe, staleTime: 5 * 60_000 });

  const approve = useMutation({
    mutationFn: (c: Campaign) => transitionCampaign(c.id, "approved"),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ["campaigns"] });
      setToast(`"${updated.name}" approved`);
    },
    onError: (e: Error) => setToast(e.message),
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const rollup = rollupBudgets(budgets ?? []);
  const sorted = [...(campaigns ?? [])].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  );
  const shown = sorted.slice(0, limit);

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Megaphone size={14} className="text-gray-400" />
          <h2 className="text-sm font-semibold text-gray-800">Recent Campaigns</h2>
        </div>
        <Link href="/campaigns" className="flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline">
          View all <ArrowRight size={11} />
        </Link>
      </div>

      <div className="divide-y divide-gray-50">
        {isLoading && <p className="px-5 py-8 text-center text-sm text-gray-400">Loading…</p>}
        {!isLoading && shown.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-gray-400">
            No campaigns yet.{" "}
            <Link href="/campaigns" className="text-violet-600 hover:underline">Create one</Link>
          </p>
        )}
        {shown.map((c) => (
          <CampaignRow
            key={c.id}
            c={c}
            budget={rollup.get(c.id)}
            canUserApprove={canApproveCampaign(me?.role, { isOwner: c.created_by === me?.id })}
            approving={approve.isPending}
            onApprove={(camp) => approve.mutate(camp)}
          />
        ))}
      </div>

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-800 shadow-lg">
          <CheckCircle2 size={15} className="text-emerald-500" />
          {toast}
        </div>
      )}
    </div>
  );
}
