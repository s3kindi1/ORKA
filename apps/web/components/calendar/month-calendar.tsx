"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft, ChevronRight, Plus, X, Trash2, Loader2, CalendarDays, Link2,
} from "lucide-react";
import {
  listCalendarEvents, createCalendarEvent, deleteCalendarEvent, listCampaigns,
  type CalendarEvent, type CalendarEventType,
} from "@/lib/api";

// ── Type styling ──────────────────────────────────────────────────────

const TYPE_STYLE: Record<CalendarEventType, { chip: string; dot: string; label: string }> = {
  campaign: { chip: "bg-violet-100 text-violet-700 border-violet-200", dot: "bg-violet-500", label: "Campaign" },
  launch:   { chip: "bg-emerald-100 text-emerald-700 border-emerald-200", dot: "bg-emerald-500", label: "Launch" },
  meeting:  { chip: "bg-sky-100 text-sky-700 border-sky-200", dot: "bg-sky-500", label: "Meeting" },
  deadline: { chip: "bg-rose-100 text-rose-700 border-rose-200", dot: "bg-rose-500", label: "Deadline" },
  review:   { chip: "bg-amber-100 text-amber-700 border-amber-200", dot: "bg-amber-500", label: "Review" },
  other:    { chip: "bg-gray-100 text-gray-600 border-gray-200", dot: "bg-gray-400", label: "Other" },
};
const TYPES = Object.keys(TYPE_STYLE) as CalendarEventType[];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// ── Date helpers ──────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");
const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function monthGrid(year: number, month: number): Date[] {
  const startDow = new Date(year, month, 1).getDay();
  const gridStart = new Date(year, month, 1 - startDow);
  return Array.from({ length: 42 }, (_, i) =>
    new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i),
  );
}

const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";
const sel = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none";

// ── Booking modal (Outlook-style) ─────────────────────────────────────

function BookingModal({ day, onClose }: { day: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: campaigns } = useQuery({ queryKey: ["campaigns"], queryFn: () => listCampaigns() });
  const [form, setForm] = useState({
    title: "", event_type: "campaign" as CalendarEventType,
    start_date: day, end_date: day, campaign_id: "", notes: "",
  });
  const up = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));
  const valid = form.title && form.end_date >= form.start_date;

  const mut = useMutation({
    mutationFn: () => createCalendarEvent({
      title: form.title, event_type: form.event_type,
      start_date: form.start_date, end_date: form.end_date,
      ...(form.campaign_id ? { campaign_id: form.campaign_id } : {}),
      ...(form.notes ? { notes: form.notes } : {}),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["calendar-events"] }); onClose(); },
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">New calendar slot</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Title *</label>
            <input value={form.title} onChange={(e) => up("title", e.target.value)} autoFocus placeholder="e.g. Ramadan Campaign kickoff" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Type</label>
            <div className="flex flex-wrap gap-1.5">
              {TYPES.map((t) => (
                <button key={t} onClick={() => up("event_type", t)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    form.event_type === t ? TYPE_STYLE[t].chip : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                  }`}>
                  {TYPE_STYLE[t].label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">Start *</label>
              <input type="date" value={form.start_date} onChange={(e) => up("start_date", e.target.value)} className={inp} />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">End *</label>
              <input type="date" value={form.end_date} min={form.start_date} onChange={(e) => up("end_date", e.target.value)} className={inp} />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Link campaign (optional)</label>
            <select value={form.campaign_id} onChange={(e) => up("campaign_id", e.target.value)} className={sel}>
              <option value="">— None —</option>
              {campaigns?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Notes (optional)</label>
            <textarea value={form.notes} onChange={(e) => up("notes", e.target.value)} rows={2} placeholder="Details for the team…" className={`${inp} resize-none`} />
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
            <button disabled={!valid || mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors">
              {mut.isPending ? "Booking…" : "Book slot"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Event detail popover ──────────────────────────────────────────────

function EventDetail({ event, onClose }: { event: CalendarEvent; onClose: () => void }) {
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => deleteCalendarEvent(event.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["calendar-events"] }); onClose(); },
  });
  const st = TYPE_STYLE[event.event_type];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <p className="text-sm font-semibold text-gray-900">{event.title}</p>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${st.chip}`}>{st.label}</span>
        </div>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-gray-400">Dates</dt>
            <dd className="text-gray-800">{event.start_date}{event.end_date !== event.start_date ? ` → ${event.end_date}` : ""}</dd></div>
          {event.campaign_id && (
            <div className="flex items-center gap-1.5 text-xs text-violet-600"><Link2 size={12} /> Linked to a campaign</div>
          )}
          {event.notes && <p className="rounded-lg bg-gray-50 p-2.5 text-xs text-gray-600">{event.notes}</p>}
        </dl>
        <div className="mt-4 flex gap-2">
          <button onClick={() => del.mutate()} disabled={del.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors">
            {del.isPending ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Delete
          </button>
          <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Close</button>
        </div>
      </div>
    </div>
  );
}

// ── Month calendar ────────────────────────────────────────────────────

export function MonthCalendar() {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [booking, setBooking] = useState<string | null>(null);
  const [detail, setDetail] = useState<CalendarEvent | null>(null);

  const grid = useMemo(() => monthGrid(cursor.y, cursor.m), [cursor]);
  const rangeStart = toISO(grid[0]!);
  const rangeEnd = toISO(grid[41]!);
  const todayISO = toISO(new Date());

  const { data: events } = useQuery({
    queryKey: ["calendar-events", rangeStart, rangeEnd],
    queryFn: () => listCalendarEvents(rangeStart, rangeEnd),
  });

  // Index events by day for O(1) cell lookup.
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events ?? []) {
      for (const day of grid) {
        const iso = toISO(day);
        if (iso >= e.start_date && iso <= e.end_date) {
          (map.get(iso) ?? map.set(iso, []).get(iso)!).push(e);
        }
      }
    }
    return map;
  }, [events, grid]);

  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const shift = (delta: number) => setCursor((c) => {
    const d = new Date(c.y, c.m + delta, 1);
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      {booking && <BookingModal day={booking} onClose={() => setBooking(null)} />}
      {detail && <EventDetail event={detail} onClose={() => setDetail(null)} />}

      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
        <div className="flex items-center gap-3">
          <CalendarDays size={15} className="text-gray-400" />
          <h3 className="text-sm font-semibold text-gray-800">{monthLabel}</h3>
          <div className="flex items-center gap-1">
            <button onClick={() => shift(-1)} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><ChevronLeft size={15} /></button>
            <button onClick={() => { const d = new Date(); setCursor({ y: d.getFullYear(), m: d.getMonth() }); }}
              className="rounded-lg px-2 py-1 text-xs font-medium text-gray-500 hover:bg-gray-100">Today</button>
            <button onClick={() => shift(1)} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"><ChevronRight size={15} /></button>
          </div>
        </div>
        <button onClick={() => setBooking(todayISO)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-violet-700 transition-colors">
          <Plus size={13} /> New slot
        </button>
      </div>

      {/* Weekday header */}
      <div className="grid grid-cols-7 border-b border-gray-100">
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-2 py-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-gray-400">{d}</div>
        ))}
      </div>

      {/* Day grid */}
      <div className="grid grid-cols-7">
        {grid.map((day, i) => {
          const iso = toISO(day);
          const inMonth = day.getMonth() === cursor.m;
          const isToday = iso === todayISO;
          const dayEvents = byDay.get(iso) ?? [];
          return (
            <div key={i}
              onClick={() => setBooking(iso)}
              className={`group min-h-[92px] cursor-pointer border-b border-r border-gray-50 p-1.5 transition-colors hover:bg-violet-50/40 ${
                inMonth ? "bg-white" : "bg-gray-50/40"
              } ${i % 7 === 6 ? "border-r-0" : ""}`}
            >
              <div className="flex items-center justify-between">
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                  isToday ? "bg-violet-600 font-semibold text-white" : inMonth ? "text-gray-700" : "text-gray-300"
                }`}>{day.getDate()}</span>
                <Plus size={12} className="text-gray-300 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <div className="mt-1 space-y-0.5">
                {dayEvents.slice(0, 3).map((e) => (
                  <button key={e.id + iso}
                    onClick={(ev) => { ev.stopPropagation(); setDetail(e); }}
                    className={`block w-full truncate rounded border px-1.5 py-0.5 text-left text-[10px] font-medium ${TYPE_STYLE[e.event_type].chip}`}
                    title={e.title}>
                    {e.title}
                  </button>
                ))}
                {dayEvents.length > 3 && (
                  <p className="pl-1 text-[10px] text-gray-400">+{dayEvents.length - 3} more</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 px-5 py-2">
        {TYPES.map((t) => (
          <span key={t} className="flex items-center gap-1 text-[10px] text-gray-400">
            <span className={`h-2 w-2 rounded-full ${TYPE_STYLE[t].dot}`} /> {TYPE_STYLE[t].label}
          </span>
        ))}
      </div>
    </div>
  );
}
