"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Edit2, Check, X, Sparkles, ChevronRight,
  Calendar, DollarSign, Target, Clock, AlertTriangle, Loader2,
} from "lucide-react";
import {
  getCampaign, updateCampaign, transitionCampaign, getMe, canApproveCampaign,
  listBudgets, getAISummary, type Campaign, type Budget,
} from "@/lib/api";

// ── Status helpers ─────────────────────────────────────────────────────

const STATUS_BADGE: Record<Campaign["status"], string> = {
  draft:            "bg-gray-100 text-gray-600",
  pending_approval: "bg-amber-100 text-amber-700",
  approved:         "bg-violet-100 text-violet-700",
  live:             "bg-emerald-100 text-emerald-700",
  completed:        "bg-gray-100 text-gray-500",
};

type Action = { label: string; next: Campaign["status"]; style: string };
const PRIMARY = "bg-violet-600 text-white hover:bg-violet-700";
const APPROVE = "bg-emerald-600 text-white hover:bg-emerald-700";
const GO_LIVE = "bg-emerald-600 text-white hover:bg-emerald-700";
const DONE = "bg-gray-600 text-white hover:bg-gray-700";
const SECONDARY = "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50";

// Build the available status actions for the current user. Approval is gated to
// org-admins who are not the campaign creator (separation of duties), mirroring
// the backend so we never show a button that 403s.
function actionsFor(campaign: Campaign, canApprove: boolean): Action[] {
  switch (campaign.status) {
    case "draft":
      return [{ label: "Submit for approval", next: "pending_approval", style: PRIMARY }];
    case "pending_approval":
      return canApprove
        ? [
            { label: "Approve", next: "approved", style: APPROVE },
            { label: "Send back to draft", next: "draft", style: SECONDARY },
          ]
        : [];
    case "approved":
      return [{ label: "Go live", next: "live", style: GO_LIVE }];
    case "live":
      return [{ label: "Mark completed", next: "completed", style: DONE }];
    default:
      return [];
  }
}

// ── Inline edit field ──────────────────────────────────────────────────

function EditableField({
  label, value, multiline = false, onSave,
}: { label: string; value: string | null; multiline?: boolean; onSave: (v: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");

  function save() { onSave(draft); setEditing(false); }
  function cancel() { setDraft(value ?? ""); setEditing(false); }

  const baseInput = "w-full rounded-lg border border-violet-400 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-violet-500/30";

  if (editing) {
    return (
      <div>
        <p className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-400">{label}</p>
        {multiline
          ? <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} className={`${baseInput} resize-none`} autoFocus />
          : <input value={draft} onChange={(e) => setDraft(e.target.value)} className={baseInput} autoFocus onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") cancel(); }} />
        }
        <div className="mt-1.5 flex gap-2">
          <button onClick={save} className="flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-700"><Check size={11} />Save</button>
          <button onClick={cancel} className="flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50"><X size={11} />Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-400">{label}</p>
      <div className="group flex items-start gap-2">
        <p className={`flex-1 text-sm ${value ? "text-gray-900" : "italic text-gray-400"}`}>
          {value || `Add ${label.toLowerCase()}…`}
        </p>
        <button onClick={() => setEditing(true)} className="shrink-0 rounded p-1 text-gray-300 opacity-0 hover:bg-gray-100 hover:text-gray-600 group-hover:opacity-100 transition-opacity">
          <Edit2 size={11} />
        </button>
      </div>
    </div>
  );
}

// ── AI Summary panel ───────────────────────────────────────────────────

function AISummaryPanel({ campaignId, campaign }: { campaignId: string; campaign: Campaign }) {
  const [summary, setSummary] = useState<{ content: string; confidence: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: () => getAISummary(campaignId),
    onSuccess: (data) => { setSummary(data); setError(null); },
    onError: (e: Error) => setError(e.message),
  });

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-violet-500" />
          <h3 className="text-sm font-semibold text-gray-800">AI Summary</h3>
        </div>
        <button
          onClick={() => mut.mutate()}
          disabled={mut.isPending}
          className="flex items-center gap-1.5 rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-600 hover:bg-violet-100 disabled:opacity-50 transition-colors"
        >
          {mut.isPending ? <Loader2 size={11} className="animate-spin" /> : <Sparkles size={11} />}
          {mut.isPending ? "Generating…" : summary ? "Regenerate" : "Generate summary"}
        </button>
      </div>

      <div className="p-5">
        {!summary && !error && !mut.isPending && (
          <p className="text-sm text-gray-400">
            Click <strong className="text-gray-600">Generate summary</strong> to get an AI-powered overview of this campaign.
          </p>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-600">
            <AlertTriangle size={13} />
            {error}
          </div>
        )}
        {summary && (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-gray-700 whitespace-pre-line">{summary.content}</p>
            <div className="flex items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-600">
                <Sparkles size={9} />AI-generated
              </span>
              <span className="text-[10px] text-gray-400">Confidence: {Math.round(summary.confidence * 100)}%</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Budget mini-card ───────────────────────────────────────────────────

function BudgetCard({ b }: { b: Budget }) {
  const total = parseFloat(b.total_amount);
  const spent = parseFloat(b.actual_spend);
  const spentPct = total ? Math.min(100, (spent / total) * 100) : 0;

  return (
    <Link href="/budgets"
      className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-4 shadow-sm hover:border-violet-200 hover:shadow-md transition-all">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-gray-900">{b.name}</p>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div className={`h-full rounded-full transition-all ${spentPct >= 80 ? "bg-amber-400" : "bg-emerald-500"}`}
            style={{ width: `${spentPct}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-gray-400">
          {b.currency} {Number(b.actual_spend).toLocaleString()} spent of {Number(b.total_amount).toLocaleString()}
          {spentPct >= 80 && <span className="ml-2 text-amber-600 font-medium">⚠ 80% threshold</span>}
        </p>
      </div>
      <div className="ml-4 shrink-0">
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${b.status === "approved" ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>
          {b.status}
        </span>
      </div>
    </Link>
  );
}

// ── Page ───────────────────────────────────────────────────────────────

export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();

  const { data: campaign, isLoading, error } = useQuery({
    queryKey: ["campaign", id],
    queryFn: () => getCampaign(id),
  });

  const { data: me } = useQuery({ queryKey: ["me"], queryFn: getMe });

  const { data: budgets } = useQuery({
    queryKey: ["budgets", id],
    queryFn: () => listBudgets(id),
    enabled: !!id,
  });

  const update = useMutation({
    mutationFn: (body: Parameters<typeof updateCampaign>[1]) => updateCampaign(id, body),
    onSuccess: (data) => qc.setQueryData(["campaign", id], data),
  });

  const transition = useMutation({
    mutationFn: (status: Campaign["status"]) => transitionCampaign(id, status),
    onSuccess: (data) => {
      qc.setQueryData(["campaign", id], data);
      qc.invalidateQueries({ queryKey: ["campaigns"] });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-gray-100" />
        ))}
      </div>
    );
  }

  if (error || !campaign) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white py-20 shadow-sm">
        <p className="text-sm text-gray-500">Campaign not found.</p>
        <button onClick={() => router.push("/campaigns")} className="text-sm font-medium text-violet-600 hover:underline">
          Back to campaigns
        </button>
      </div>
    );
  }

  const isOwner = !!me && me.id === campaign.created_by;
  const canApprove = canApproveCampaign(me?.role, { isOwner });
  const actions = actionsFor(campaign, canApprove);
  // Explain why the approve action is unavailable while awaiting approval.
  const pendingNote =
    campaign.status === "pending_approval" && !canApprove
      ? isOwner
        ? "You submitted this campaign — another org admin must approve it."
        : "Awaiting approval from an org admin."
      : null;

  return (
    <div className="space-y-5">
      {/* Back + header */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/campaigns" className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-gray-700">
            <ArrowLeft size={12} />Back to Campaigns
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-gray-900">{campaign.name}</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_BADGE[campaign.status]}`}>
              {campaign.status.replace("_", " ")}
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-400">
            Created {new Date(campaign.created_at).toLocaleDateString()}
            {campaign.approved_at && ` · Approved ${new Date(campaign.approved_at).toLocaleDateString()}`}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          {actions.length > 0 && (
            <div className="flex gap-2">
              {actions.map((a) => (
                <button
                  key={a.next}
                  disabled={transition.isPending}
                  onClick={() => transition.mutate(a.next)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold shadow-sm disabled:opacity-50 transition-colors ${a.style}`}
                >
                  {transition.isPending && transition.variables === a.next ? "Updating…" : a.label}
                </button>
              ))}
            </div>
          )}
          {pendingNote && (
            <p className="flex items-center gap-1.5 text-right text-xs text-amber-600">
              <Clock size={12} className="shrink-0" />{pendingNote}
            </p>
          )}
          {transition.error && (
            <p className="flex items-center gap-1.5 text-right text-xs text-red-600">
              <AlertTriangle size={12} className="shrink-0" />{(transition.error as Error).message}
            </p>
          )}
        </div>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left — 2/3 */}
        <div className="space-y-5 lg:col-span-2">
          {/* Details card */}
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-gray-800">Campaign Details</h2>
            </div>
            <div className="divide-y divide-gray-50">
              <div className="px-5 py-4">
                <EditableField label="Name" value={campaign.name}
                  onSave={(v) => update.mutate({ name: v })} />
              </div>
              <div className="px-5 py-4">
                <EditableField label="Objective" value={campaign.objective} multiline
                  onSave={(v) => update.mutate({ objective: v })} />
              </div>
              <div className="grid grid-cols-2 divide-x divide-gray-50">
                <div className="px-5 py-4">
                  <EditableField label="Start Date" value={campaign.start_date}
                    onSave={(v) => update.mutate({ start_date: v })} />
                </div>
                <div className="px-5 py-4">
                  <EditableField label="End Date" value={campaign.end_date}
                    onSave={(v) => update.mutate({ end_date: v })} />
                </div>
              </div>
              <div className="px-5 py-4">
                <EditableField label="Total Budget (OMR)" value={campaign.budget_total}
                  onSave={(v) => update.mutate({ budget_total: v })} />
              </div>
            </div>
          </div>

          {/* AI Summary */}
          <AISummaryPanel campaignId={id} campaign={campaign} />
        </div>

        {/* Right — 1/3 */}
        <div className="space-y-5">
          {/* Quick stats */}
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-gray-800">Overview</h2>
            </div>
            <div className="divide-y divide-gray-50">
              {[
                { icon: Target, label: "Status", value: campaign.status.replace("_", " "), className: "capitalize" },
                { icon: Calendar, label: "Duration", value: campaign.start_date && campaign.end_date ? `${campaign.start_date} → ${campaign.end_date}` : "Not set" },
                { icon: DollarSign, label: "Budget", value: campaign.budget_total ? `OMR ${Number(campaign.budget_total).toLocaleString()}` : "Not set" },
                { icon: Clock, label: "Created", value: new Date(campaign.created_at).toLocaleDateString() },
              ].map(({ icon: Icon, label, value, className }) => (
                <div key={label} className="flex items-center gap-3 px-4 py-3">
                  <Icon size={14} className="shrink-0 text-gray-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-gray-400">{label}</p>
                    <p className={`mt-0.5 text-sm font-medium text-gray-800 ${className ?? ""}`}>{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Budgets */}
          <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h2 className="text-sm font-semibold text-gray-800">Budgets</h2>
              <Link href="/budgets" className="flex items-center gap-0.5 text-xs font-medium text-violet-600 hover:underline">
                Manage <ChevronRight size={11} />
              </Link>
            </div>
            <div className="p-4 space-y-2.5">
              {!budgets?.length && (
                <p className="text-center text-sm text-gray-400 py-4">
                  No budgets linked.{" "}
                  <Link href="/budgets" className="text-violet-600 hover:underline">Add one</Link>
                </p>
              )}
              {budgets?.map((b) => <BudgetCard key={b.id} b={b} />)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
