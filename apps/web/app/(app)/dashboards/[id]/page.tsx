"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Plus, X, Trash2, Maximize2, BarChart3, LineChart, PieChart,
  Table as TableIcon, Map as MapIcon, Type, Image as ImageIcon, Gauge, type LucideIcon,
} from "lucide-react";
import {
  getDashboard, listWidgets, addWidget, updateWidget, deleteWidget,
  type Widget, type WidgetType,
} from "@/lib/api";

const WIDGET_META: Record<WidgetType, { label: string; icon: LucideIcon }> = {
  kpi_card: { label: "KPI Card", icon: Gauge },
  line_chart: { label: "Line Chart", icon: LineChart },
  bar_chart: { label: "Bar Chart", icon: BarChart3 },
  pie_chart: { label: "Pie Chart", icon: PieChart },
  table: { label: "Table", icon: TableIcon },
  map: { label: "Map", icon: MapIcon },
  text: { label: "Text", icon: Type },
  image: { label: "Image", icon: ImageIcon },
};
const WIDGET_TYPES = Object.keys(WIDGET_META) as WidgetType[];
const WIDTHS = [4, 6, 12]; // third / half / full
const widthLabel = (w: number) => (w >= 12 ? "Full" : w >= 6 ? "Half" : "Third");

// ── Widget previews (sample visuals) ──────────────────────────────────

function WidgetPreview({ widget }: { widget: Widget }) {
  switch (widget.widget_type) {
    case "kpi_card":
      return (
        <div className="flex h-full flex-col justify-center">
          <p className="text-3xl font-bold text-gray-900">—</p>
          <p className="mt-1 text-xs text-gray-400">Configure a metric source</p>
        </div>
      );
    case "line_chart":
      return (
        <svg viewBox="0 0 200 60" className="h-full w-full text-violet-400" preserveAspectRatio="none">
          <polyline points="0,50 30,40 60,45 90,25 120,30 150,12 200,20" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case "bar_chart":
      return (
        <svg viewBox="0 0 200 60" className="h-full w-full text-violet-400">
          {[35, 50, 28, 44, 22, 40].map((h, i) => (
            <rect key={i} x={i * 34 + 6} y={60 - h} width="22" height={h} rx="2" fill="currentColor" opacity={0.85} />
          ))}
        </svg>
      );
    case "pie_chart":
      return (
        <div className="flex h-full items-center justify-center">
          <div className="h-16 w-16 rounded-full" style={{ background: "conic-gradient(#7c3aed 0 45%, #a78bfa 45% 70%, #ddd6fe 70% 100%)" }} />
        </div>
      );
    case "table":
      return (
        <div className="space-y-1">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex gap-2">
              <div className="h-3 flex-1 rounded bg-gray-100" />
              <div className="h-3 w-10 rounded bg-gray-100" />
            </div>
          ))}
        </div>
      );
    case "map":
      return <div className="flex h-full items-center justify-center text-gray-300"><MapIcon size={32} /></div>;
    case "text":
      return <p className="text-sm text-gray-600">{(widget.config?.text as string) || widget.title || "Text block — edit to add content."}</p>;
    case "image":
      return <div className="flex h-full items-center justify-center rounded bg-gray-50 text-gray-300"><ImageIcon size={28} /></div>;
    default:
      return null;
  }
}

// ── Add-widget modal ──────────────────────────────────────────────────

function AddWidgetModal({ dashboardId, nextY, onClose }: { dashboardId: string; nextY: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [type, setType] = useState<WidgetType>("kpi_card");
  const [title, setTitle] = useState("");
  const [width, setWidth] = useState(6);
  const mut = useMutation({
    mutationFn: () => addWidget(dashboardId, {
      widget_type: type, title: title || WIDGET_META[type].label,
      position: { x: 0, y: nextY, w: width, h: 2 },
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["widgets", dashboardId] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Add widget</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-2">
            {WIDGET_TYPES.map((t) => {
              const M = WIDGET_META[t];
              return (
                <button key={t} onClick={() => setType(t)}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-xs font-medium transition-colors ${
                    type === t ? "border-violet-300 bg-violet-50 text-violet-700" : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50"
                  }`}>
                  <M.icon size={18} /> {M.label}
                </button>
              );
            })}
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={WIDGET_META[type].label}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20" />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Width</label>
            <div className="flex gap-2">
              {WIDTHS.map((w) => (
                <button key={w} onClick={() => setWidth(w)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    width === w ? "border-violet-300 bg-violet-50 text-violet-700" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                  }`}>{widthLabel(w)}</button>
              ))}
            </div>
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button disabled={mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
              {mut.isPending ? "Adding…" : "Add widget"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Widget tile ───────────────────────────────────────────────────────

function WidgetTile({ widget, dashboardId }: { widget: Widget; dashboardId: string }) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ["widgets", dashboardId] });
  const resize = useMutation({
    mutationFn: (w: number) => updateWidget(dashboardId, widget.id, { position: { ...widget.position, w } }),
    onSuccess: invalidate,
  });
  const del = useMutation({ mutationFn: () => deleteWidget(dashboardId, widget.id), onSuccess: invalidate });

  const cycleWidth = () => {
    const idx = WIDTHS.indexOf(widget.position.w);
    resize.mutate(WIDTHS[(idx + 1) % WIDTHS.length]!);
  };
  const M = WIDGET_META[widget.widget_type];

  return (
    <div className="group flex flex-col rounded-xl border border-gray-200 bg-white p-4 shadow-sm" style={{ gridColumn: `span ${widget.position.w}` }}>
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-medium text-gray-800"><M.icon size={13} className="text-gray-400" /> {widget.title || M.label}</span>
        <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button onClick={cycleWidth} title={`Width: ${widthLabel(widget.position.w)}`}
            className="rounded p-1 text-gray-300 hover:bg-gray-100 hover:text-gray-600"><Maximize2 size={12} /></button>
          <button onClick={() => del.mutate()} title="Remove"
            className="rounded p-1 text-gray-300 hover:bg-red-50 hover:text-red-500"><Trash2 size={12} /></button>
        </div>
      </div>
      <div className="min-h-[80px] flex-1"><WidgetPreview widget={widget} /></div>
    </div>
  );
}

// ── Builder page ──────────────────────────────────────────────────────

export default function DashboardBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const [addOpen, setAddOpen] = useState(false);
  const { data: dashboard } = useQuery({ queryKey: ["dashboard", id], queryFn: () => getDashboard(id) });
  const { data: widgets, isLoading } = useQuery({ queryKey: ["widgets", id], queryFn: () => listWidgets(id) });

  const nextY = (widgets?.length ?? 0);

  return (
    <div className="space-y-5">
      {addOpen && <AddWidgetModal dashboardId={id} nextY={nextY} onClose={() => setAddOpen(false)} />}

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/dashboards" className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-gray-700">
            <ArrowLeft size={12} /> Back to Dashboards
          </Link>
          <h1 className="text-xl font-bold text-gray-900">{dashboard?.title ?? "Dashboard"}</h1>
          {dashboard?.description && <p className="mt-0.5 text-sm text-gray-400">{dashboard.description}</p>}
        </div>
        <button onClick={() => setAddOpen(true)} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700">
          <Plus size={14} /> Add widget
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-12 gap-4">{[...Array(3)].map((_, i) => <div key={i} className="col-span-4 h-32 animate-pulse rounded-xl bg-gray-100" />)}</div>
      ) : !widgets?.length ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-24">
          <Gauge size={28} className="text-gray-300" />
          <p className="text-sm text-gray-400">Empty canvas — add a widget to begin.</p>
          <button onClick={() => setAddOpen(true)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">Add your first widget</button>
        </div>
      ) : (
        <div className="grid grid-cols-12 gap-4">
          {widgets.map((w) => <WidgetTile key={w.id} widget={w} dashboardId={id} />)}
        </div>
      )}
    </div>
  );
}
