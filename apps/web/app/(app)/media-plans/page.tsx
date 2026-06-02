"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Plus,
  ChevronDown,
  ChevronRight,
  CheckCircle,
  Clock,
  Tv,
  Radio,
  Search,
} from "lucide-react";
import {
  listMediaPlans,
  listCampaigns,
  createMediaPlan,
  approveMediaPlan,
  addChannel,
  type MediaPlan,
  type MediaChannel,
} from "@/lib/api";

const OBJECTIVES = ["awareness", "consideration", "conversion", "retention"];
const CHANNELS = [
  "google_search", "google_display", "meta", "tiktok",
  "linkedin", "youtube", "ooh", "print", "tv", "radio", "other",
];

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-slate-700 text-slate-300",
  approved: "bg-emerald-500/20 text-emerald-300",
  live: "bg-violet-500/20 text-violet-300",
  completed: "bg-slate-600 text-slate-400",
};

function fmt(n: string | number, currency = "OMR") {
  return `${currency} ${Number(n).toLocaleString(undefined, { minimumFractionDigits: 0 })}`;
}

// ── Create plan modal ─────────────────────────────────────────────────

function CreateModal({ campaigns, onClose }: { campaigns: { id: string; name: string }[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    title: "", objective: "awareness", total_budget: "",
    currency: "OMR", start_date: "", end_date: "", campaign_id: "",
  });
  const f = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const mut = useMutation({
    mutationFn: createMediaPlan,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["media-plans"] }); onClose(); },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="mb-5 text-base font-semibold text-white">New Media Plan</h2>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Title *</label>
            <input value={form.title} onChange={(e) => f("title", e.target.value)}
              placeholder="GCC Q3 Media Plan"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">Objective</label>
              <select value={form.objective} onChange={(e) => f("objective", e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
                {OBJECTIVES.map((o) => <option key={o} value={o} className="capitalize">{o}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">Currency</label>
              <select value={form.currency} onChange={(e) => f("currency", e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
                {["OMR", "AED", "SAR", "USD"].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Total Budget *</label>
            <input value={form.total_budget} onChange={(e) => f("total_budget", e.target.value)}
              type="number" placeholder="100000"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">Start Date *</label>
              <input value={form.start_date} onChange={(e) => f("start_date", e.target.value)} type="date"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-400">End Date *</label>
              <input value={form.end_date} onChange={(e) => f("end_date", e.target.value)} type="date"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none" />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Link to Campaign (optional)</label>
            <select value={form.campaign_id} onChange={(e) => f("campaign_id", e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
              <option value="">— None —</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          {mut.error && <p className="text-sm text-rose-400">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
            <button disabled={!form.title || !form.total_budget || !form.start_date || !form.end_date || mut.isPending}
              onClick={() => mut.mutate({
                title: form.title, objective: form.objective,
                total_budget: form.total_budget, currency: form.currency,
                start_date: form.start_date, end_date: form.end_date,
                ...(form.campaign_id ? { campaign_id: form.campaign_id } : {}),
              })}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
              {mut.isPending ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Add channel modal ─────────────────────────────────────────────────

function AddChannelModal({ planId, remaining, currency, onClose }: {
  planId: string; remaining: number; currency: string; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [channel, setChannel] = useState("meta");
  const [budget, setBudget] = useState("");
  const [notes, setNotes] = useState("");
  const mut = useMutation({
    mutationFn: () => addChannel(planId, {
      channel, allocated_budget: budget,
      ...(notes ? { notes } : {}),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["media-plans"] }); onClose(); },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h2 className="mb-1 text-base font-semibold text-white">Add Channel</h2>
        <p className="mb-5 text-sm text-slate-400">Remaining: {fmt(remaining, currency)}</p>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Channel</label>
            <select value={channel} onChange={(e) => setChannel(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-violet-500 focus:outline-none">
              {CHANNELS.map((c) => <option key={c} value={c} className="capitalize">{c.replace("_", " ")}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Budget ({currency}) *</label>
            <input value={budget} onChange={(e) => setBudget(e.target.value)} type="number"
              placeholder="20000" max={remaining}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-400">Notes (optional)</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Q3 awareness push"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
          </div>
          {mut.error && <p className="text-sm text-rose-400">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-2">
            <button onClick={onClose} className="flex-1 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">Cancel</button>
            <button disabled={!budget || mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
              {mut.isPending ? "Adding…" : "Add"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Plan row (expandable) ─────────────────────────────────────────────

function PlanRow({ plan }: { plan: MediaPlan }) {
  const [open, setOpen] = useState(false);
  const [addCh, setAddCh] = useState(false);
  const qc = useQueryClient();
  const approve = useMutation({
    mutationFn: () => approveMediaPlan(plan.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["media-plans"] }),
  });

  const { data: detail } = useQuery({
    queryKey: ["media-plan", plan.id],
    queryFn: async () => {
      const r = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"}/api/v1/media-plans/${plan.id}`,
        { headers: { Authorization: `Bearer ${(await import("@/lib/api")).getToken() ?? ""}` } },
      );
      return r.json() as Promise<MediaPlan & { channels?: MediaChannel[] }>;
    },
    enabled: open,
  });

  const total = parseFloat(plan.total_budget);
  const allocated = (detail as (MediaPlan & { channels?: MediaChannel[] }) | undefined)?.channels?.reduce(
    (s, c) => s + parseFloat(c.allocated_budget), 0,
  ) ?? 0;
  const remaining = total - allocated;

  return (
    <>
      {addCh && (
        <AddChannelModal
          planId={plan.id} remaining={remaining}
          currency={plan.currency} onClose={() => setAddCh(false)}
        />
      )}
      <div className="rounded-xl border border-slate-800 bg-slate-900">
        {/* Header */}
        <div className="flex items-center gap-3 p-4 cursor-pointer" onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={14} className="text-slate-500" /> : <ChevronRight size={14} className="text-slate-500" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-3">
              <span className="font-medium text-white text-sm">{plan.title}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[plan.status] ?? "bg-slate-700 text-slate-300"}`}>
                {plan.status}
              </span>
              <span className="text-xs text-slate-500 capitalize">{plan.objective}</span>
            </div>
            <div className="mt-1 flex gap-4 text-xs text-slate-500">
              <span>{fmt(plan.total_budget, plan.currency)}</span>
              <span>{plan.start_date} → {plan.end_date}</span>
            </div>
          </div>
          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            {plan.status === "draft" && (
              <>
                <button onClick={() => setAddCh(true)}
                  className="rounded-lg bg-violet-600/20 px-2.5 py-1 text-xs font-medium text-violet-300 hover:bg-violet-600/40">
                  + Channel
                </button>
                <button disabled={approve.isPending} onClick={() => approve.mutate()}
                  className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50">
                  Approve
                </button>
              </>
            )}
          </div>
        </div>

        {/* Expanded channels */}
        {open && (
          <div className="border-t border-slate-800 px-4 pb-4 pt-3">
            {!detail && <p className="text-xs text-slate-500">Loading channels…</p>}
            {detail && (!("channels" in detail) || !(detail as MediaPlan & { channels?: MediaChannel[] }).channels?.length) && (
              <p className="text-xs text-slate-500">No channels added yet. Click <strong className="text-slate-300">+ Channel</strong> to add one.</p>
            )}
            {detail && (detail as MediaPlan & { channels?: MediaChannel[] }).channels?.map((ch) => (
              <div key={ch.id} className="mb-2 rounded-lg border border-slate-800 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium capitalize text-slate-200">{ch.channel.replace("_", " ")}</span>
                  <span className="text-sm font-semibold text-violet-300">{fmt(ch.allocated_budget, plan.currency)}</span>
                </div>
                {ch.notes && <p className="mt-1 text-xs text-slate-500">{ch.notes}</p>}
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className="h-full rounded-full bg-violet-500"
                    style={{ width: `${Math.min(100, (parseFloat(ch.allocated_budget) / total) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function MediaPlansPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState("");

  const { data: plans, isLoading } = useQuery({ queryKey: ["media-plans"], queryFn: listMediaPlans });
  const { data: campaigns } = useQuery({ queryKey: ["campaigns"], queryFn: listCampaigns });

  const filtered = plans?.filter((p) => p.title.toLowerCase().includes(search.toLowerCase()));
  const totalBudget = plans?.reduce((s, p) => s + parseFloat(p.total_budget), 0) ?? 0;
  const currency = plans?.[0]?.currency ?? "OMR";

  return (
    <>
      {showCreate && <CreateModal campaigns={campaigns ?? []} onClose={() => setShowCreate(false)} />}
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">Media Plans</h2>
            <p className="mt-0.5 text-sm text-slate-400">
              {plans?.length ?? 0} plans · {fmt(totalBudget, currency)} total planned
            </p>
          </div>
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500">
            <Plus size={15} />New Plan
          </button>
        </div>

        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search plans…"
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-4 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none" />
        </div>

        {isLoading && <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-800" />)}</div>}

        {!isLoading && filtered?.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-800 py-24">
            <Calendar size={32} className="text-slate-700" />
            <p className="text-sm text-slate-500">{search ? "No plans match." : "No media plans yet."}</p>
            {!search && (
              <button onClick={() => setShowCreate(true)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">
                Create your first plan
              </button>
            )}
          </div>
        )}

        {filtered && filtered.length > 0 && (
          <div className="space-y-3">
            {filtered.map((p) => <PlanRow key={p.id} plan={p} />)}
          </div>
        )}
      </div>
    </>
  );
}
