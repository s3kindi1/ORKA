"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Plus, CheckCircle2, Copy, CalendarDays, Loader2, X, AlertTriangle,
  Eye, EyeOff,
} from "lucide-react";
import { MonthCalendar } from "@/components/calendar/month-calendar";
import {
  getMediaPlanCalendar, addChannel, addFlight, approveMediaPlan, duplicateMediaPlan,
  type MediaPlanCalendar, type MediaChannel, type MediaFlight,
} from "@/lib/api";

// ── Constants ─────────────────────────────────────────────────────────

const CHANNELS = ["google_search","google_display","meta","tiktok","linkedin","youtube","ooh","print","tv","radio","other"];
const DAY = 86_400_000;
const WEEK_PX = 64; // pixels per week column
const LABEL_PX = 168;

const FLIGHT_STATUS: Record<string, { bar: string; chip: string; label: string }> = {
  planned:   { bar: "bg-violet-500",  chip: "bg-violet-100 text-violet-700",   label: "Planned" },
  live:      { bar: "bg-emerald-500", chip: "bg-emerald-100 text-emerald-700", label: "Live" },
  paused:    { bar: "bg-amber-500",   chip: "bg-amber-100 text-amber-700",     label: "Paused" },
  completed: { bar: "bg-gray-400",    chip: "bg-gray-100 text-gray-600",       label: "Completed" },
};

const PLAN_STATUS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600", approved: "bg-emerald-100 text-emerald-700",
  live: "bg-violet-100 text-violet-700", completed: "bg-gray-100 text-gray-500",
};

// ── Date helpers ──────────────────────────────────────────────────────

function parseDate(s: string): Date {
  return new Date(`${s}T00:00:00`);
}
function fmtShort(d: Date): string {
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY);
}
function money(n: string | number, c = "OMR"): string {
  return `${c} ${Number(n).toLocaleString()}`;
}

// ── Add-channel modal ─────────────────────────────────────────────────

const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const sel = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none";
const btnP = "rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors";
const btnS = "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors";

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AddChannelModal({ planId, remaining, currency, onClose }: {
  planId: string; remaining: number; currency: string; onClose: () => void;
}) {
  const qc = useQueryClient();
  const [channel, setChannel] = useState("meta");
  const [budget, setBudget] = useState("");
  const mut = useMutation({
    mutationFn: () => addChannel(planId, { channel, allocated_budget: budget }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["media-plan-calendar", planId] }); onClose(); },
  });
  const over = Number(budget) > remaining;
  return (
    <Modal title="Add Channel" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-gray-500">Remaining budget: <strong className="text-gray-800">{money(remaining, currency)}</strong></p>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Channel</label>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className={sel}>
            {CHANNELS.map((c) => <option key={c} value={c}>{c.replace(/_/g, " ")}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Allocated budget ({currency})</label>
          <input value={budget} onChange={(e) => setBudget(e.target.value)} type="number" placeholder="20000" className={inp} />
          {over && <p className="mt-1 text-xs text-amber-600">Exceeds remaining plan budget.</p>}
        </div>
        {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className={`flex-1 ${btnS}`}>Cancel</button>
          <button disabled={!budget || mut.isPending} onClick={() => mut.mutate()} className={`flex-1 ${btnP}`}>
            {mut.isPending ? "Adding…" : "Add channel"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function AddFlightModal({ planId, channel, planStart, planEnd, onClose }: {
  planId: string; channel: MediaChannel; planStart: string; planEnd: string; onClose: () => void;
}) {
  const qc = useQueryClient();
  const allocated = Number(channel.allocated_budget);
  const flown = channel.flights.reduce((s, f) => s + Number(f.budget), 0);
  const remaining = allocated - flown;

  const [form, setForm] = useState({ title: "", start_date: planStart, end_date: planStart, budget: "", placement_type: "" });
  const up = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const datesValid = form.start_date >= planStart && form.end_date <= planEnd && form.end_date >= form.start_date;
  const overBudget = Number(form.budget) > remaining;

  const mut = useMutation({
    mutationFn: () => addFlight(planId, channel.id, {
      title: form.title, start_date: form.start_date, end_date: form.end_date,
      budget: form.budget, ...(form.placement_type ? { placement_type: form.placement_type } : {}),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["media-plan-calendar", planId] }); onClose(); },
  });

  return (
    <Modal title={`Add Flight — ${channel.channel.replace(/_/g, " ")}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-gray-500">Channel budget remaining: <strong className="text-gray-800">{money(remaining, "")}</strong></p>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">Title *</label>
          <input value={form.title} onChange={(e) => up("title", e.target.value)} placeholder="June awareness burst" className={inp} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Start *</label>
            <input value={form.start_date} onChange={(e) => up("start_date", e.target.value)} type="date" min={planStart} max={planEnd} className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">End *</label>
            <input value={form.end_date} onChange={(e) => up("end_date", e.target.value)} type="date" min={planStart} max={planEnd} className={inp} />
          </div>
        </div>
        {!datesValid && (form.start_date || form.end_date) && (
          <p className="flex items-center gap-1.5 text-xs text-amber-600">
            <AlertTriangle size={12} /> Dates must fall within the plan ({planStart} → {planEnd}) and end after start.
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Budget *</label>
            <input value={form.budget} onChange={(e) => up("budget", e.target.value)} type="number" placeholder="15000" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Placement</label>
            <input value={form.placement_type} onChange={(e) => up("placement_type", e.target.value)} placeholder="Feed" className={inp} />
          </div>
        </div>
        {overBudget && <p className="text-xs text-amber-600">Exceeds channel remaining budget (warning only).</p>}
        {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className={`flex-1 ${btnS}`}>Cancel</button>
          <button
            disabled={!form.title || !form.budget || !datesValid || mut.isPending}
            onClick={() => mut.mutate()}
            className={`flex-1 ${btnP}`}
          >
            {mut.isPending ? "Adding…" : "Add flight"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ── Gantt ─────────────────────────────────────────────────────────────

function Gantt({ plan, onAddFlight }: { plan: MediaPlanCalendar; onAddFlight: (ch: MediaChannel) => void }) {
  const [selected, setSelected] = useState<{ flight: MediaFlight; channel: string } | null>(null);

  const start = parseDate(plan.start_date);
  const end = parseDate(plan.end_date);
  const totalDays = Math.max(1, daysBetween(start, end) + 1);
  const weeks = Math.ceil(totalDays / 7);
  const trackWidth = weeks * WEEK_PX;
  const pxPerDay = WEEK_PX / 7;

  const weekCols = useMemo(
    () => Array.from({ length: weeks }, (_, i) => ({
      label: fmtShort(new Date(start.getTime() + i * 7 * DAY)),
      left: i * WEEK_PX,
    })),
    [weeks, start],
  );

  // "Today" marker (only if within range)
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayOffset = daysBetween(start, today);
  const showToday = todayOffset >= 0 && todayOffset < totalDays;

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm scrollbar-thin">
      <div style={{ width: LABEL_PX + trackWidth, minWidth: "100%" }}>
        {/* Week header */}
        <div className="flex border-b border-gray-100 bg-gray-50/60">
          <div className="sticky left-0 z-20 shrink-0 bg-gray-50/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400" style={{ width: LABEL_PX }}>
            Channel
          </div>
          <div className="relative" style={{ width: trackWidth }}>
            {weekCols.map((w, i) => (
              <div key={i} className="absolute top-0 border-l border-gray-100 py-2 pl-1.5 text-[10px] text-gray-400"
                style={{ left: w.left, height: "100%" }}>
                {w.label}
              </div>
            ))}
          </div>
        </div>

        {/* Channel rows */}
        {plan.channels.length === 0 && (
          <div className="px-4 py-10 text-center text-sm text-gray-400">
            No channels yet — add one to start scheduling flights.
          </div>
        )}
        {plan.channels.map((ch) => {
          const flown = ch.flights.reduce((s, f) => s + Number(f.budget), 0);
          return (
            <div key={ch.id} className="flex border-b border-gray-50 last:border-0">
              {/* Sticky label */}
              <div className="sticky left-0 z-10 shrink-0 border-r border-gray-100 bg-white px-4 py-3" style={{ width: LABEL_PX }}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium capitalize text-gray-800">{ch.channel.replace(/_/g, " ")}</span>
                  <button onClick={() => onAddFlight(ch)} title="Add flight"
                    className="rounded p-0.5 text-gray-300 hover:bg-violet-50 hover:text-violet-600">
                    <Plus size={13} />
                  </button>
                </div>
                <p className="mt-0.5 text-[11px] text-gray-400">{money(flown, "")} / {money(ch.allocated_budget, plan.currency)}</p>
              </div>

              {/* Timeline track */}
              <div className="relative" style={{ width: trackWidth, minHeight: 56 }}>
                {/* week gridlines */}
                {weekCols.map((w, i) => (
                  <div key={i} className="absolute top-0 h-full border-l border-gray-50" style={{ left: w.left }} />
                ))}
                {/* today marker */}
                {showToday && (
                  <div className="absolute top-0 z-10 h-full w-px bg-rose-400" style={{ left: todayOffset * pxPerDay }}>
                    <span className="absolute -top-0 left-0.5 text-[9px] font-medium text-rose-400">today</span>
                  </div>
                )}
                {/* flight bars (stacked vertically to avoid overlap) */}
                {ch.flights.map((f, idx) => {
                  const fs = parseDate(f.start_date);
                  const fe = parseDate(f.end_date);
                  const left = daysBetween(start, fs) * pxPerDay;
                  const width = Math.max(pxPerDay, (daysBetween(fs, fe) + 1) * pxPerDay);
                  const st = FLIGHT_STATUS[f.status] ?? FLIGHT_STATUS.planned!;
                  return (
                    <button
                      key={f.id}
                      onClick={() => setSelected({ flight: f, channel: ch.channel })}
                      className={`absolute flex items-center overflow-hidden rounded-md px-2 text-left text-[11px] font-medium text-white shadow-sm transition-transform hover:z-20 hover:scale-[1.02] ${st.bar}`}
                      style={{ left, width, top: 8 + (idx % 2) * 22, height: 18 }}
                      title={`${f.title} · ${f.start_date} → ${f.end_date} · ${money(f.budget, plan.currency)}`}
                    >
                      <span className="truncate">{f.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Flight detail popover */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4" onClick={() => setSelected(null)}>
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">{selected.flight.title}</p>
                <p className="text-xs capitalize text-gray-400">{selected.channel.replace(/_/g, " ")}</p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${(FLIGHT_STATUS[selected.flight.status] ?? FLIGHT_STATUS.planned!).chip}`}>
                {(FLIGHT_STATUS[selected.flight.status] ?? FLIGHT_STATUS.planned!).label}
              </span>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-400">Dates</dt><dd className="text-gray-800">{selected.flight.start_date} → {selected.flight.end_date}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-400">Budget</dt><dd className="text-gray-800">{money(selected.flight.budget, plan.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-400">Actual spend</dt><dd className="text-gray-800">{money(selected.flight.actual_spend, plan.currency)}</dd></div>
              {selected.flight.placement_type && <div className="flex justify-between"><dt className="text-gray-400">Placement</dt><dd className="text-gray-800">{selected.flight.placement_type}</dd></div>}
            </dl>
            <button onClick={() => setSelected(null)} className={`mt-4 w-full ${btnS}`}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function MediaPlanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [addChannelOpen, setAddChannelOpen] = useState(false);
  const [flightFor, setFlightFor] = useState<MediaChannel | null>(null);

  // Show/hide the shared team calendar — preference persisted per user.
  const [showCalendar, setShowCalendar] = useState(true);
  useEffect(() => {
    const saved = localStorage.getItem("orka_show_campaign_calendar");
    if (saved !== null) setShowCalendar(saved === "true");
  }, []);
  function toggleCalendar() {
    setShowCalendar((v) => {
      localStorage.setItem("orka_show_campaign_calendar", String(!v));
      return !v;
    });
  }

  const { data: plan, isLoading, error } = useQuery({
    queryKey: ["media-plan-calendar", id],
    queryFn: () => getMediaPlanCalendar(id),
  });

  const approve = useMutation({
    mutationFn: () => approveMediaPlan(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["media-plan-calendar", id] }),
  });
  const duplicate = useMutation({ mutationFn: () => duplicateMediaPlan(id) });

  if (isLoading) {
    return <div className="space-y-4"><div className="h-24 animate-pulse rounded-xl bg-gray-100" /><div className="h-64 animate-pulse rounded-xl bg-gray-100" /></div>;
  }
  if (error || !plan) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white py-20 shadow-sm">
        <p className="text-sm text-gray-500">Media plan not found.</p>
        <Link href="/media-plans" className="text-sm font-medium text-violet-600 hover:underline">Back to Media Plans</Link>
      </div>
    );
  }

  const total = Number(plan.total_budget);
  const allocated = plan.channels.reduce((s, c) => s + Number(c.allocated_budget), 0);
  const remaining = total - allocated;
  const allocatedPct = total ? Math.min(100, (allocated / total) * 100) : 0;

  return (
    <div className="space-y-5">
      {addChannelOpen && <AddChannelModal planId={id} remaining={remaining} currency={plan.currency} onClose={() => setAddChannelOpen(false)} />}
      {flightFor && <AddFlightModal planId={id} channel={flightFor} planStart={plan.start_date} planEnd={plan.end_date} onClose={() => setFlightFor(null)} />}

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/media-plans" className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-gray-700">
            <ArrowLeft size={12} /> Back to Media Plans
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-gray-900">{plan.title}</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${PLAN_STATUS[plan.status] ?? "bg-gray-100 text-gray-600"}`}>{plan.status}</span>
          </div>
          <p className="mt-1 flex items-center gap-2 text-xs text-gray-400">
            <CalendarDays size={12} /> {plan.start_date} → {plan.end_date} · <span className="capitalize">{plan.objective}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {plan.status === "draft" && (
            <button disabled={approve.isPending} onClick={() => approve.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors">
              {approve.isPending ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Approve
            </button>
          )}
          <button disabled={duplicate.isPending} onClick={() => duplicate.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors">
            <Copy size={13} /> Duplicate
          </button>
        </div>
      </div>

      {/* Budget summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Total budget", value: money(plan.total_budget, plan.currency) },
          { label: "Allocated", value: money(allocated, plan.currency), sub: `${allocatedPct.toFixed(0)}% of total` },
          { label: "Remaining", value: money(remaining, plan.currency), warn: remaining < 0 },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-400">{c.label}</p>
            <p className={`mt-1.5 text-lg font-bold ${c.warn ? "text-red-600" : "text-gray-900"}`}>{c.value}</p>
            {c.sub && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-violet-500" style={{ width: `${allocatedPct}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Shared team campaign calendar (oversee all campaigns) */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-gray-800">Team Campaign Calendar</h2>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-500">shared with your team</span>
        </div>
        <button onClick={toggleCalendar}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors">
          {showCalendar ? <EyeOff size={13} /> : <Eye size={13} />}
          {showCalendar ? "Hide calendar" : "Show calendar"}
        </button>
      </div>
      {showCalendar && <MonthCalendar />}

      {/* Media plan flight Gantt */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-gray-800">Media Calendar</h2>
          <div className="flex items-center gap-2 pl-2">
            {Object.entries(FLIGHT_STATUS).map(([k, v]) => (
              <span key={k} className="flex items-center gap-1 text-[10px] text-gray-400">
                <span className={`h-2 w-2 rounded-full ${v.bar}`} /> {v.label}
              </span>
            ))}
          </div>
        </div>
        <button onClick={() => setAddChannelOpen(true)} disabled={remaining <= 0 && plan.channels.length > 0}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50 transition-colors">
          <Plus size={13} /> Add channel
        </button>
      </div>

      <Gantt plan={plan} onAddFlight={(ch) => setFlightFor(ch)} />
    </div>
  );
}
