"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, Plus, X, Trash2, Lock, Users, Globe, ArrowRight } from "lucide-react";
import {
  listDashboards, createDashboard, deleteDashboard,
  type Dashboard, type DashboardVisibility,
} from "@/lib/api";

const VIS_ICON: Record<DashboardVisibility, typeof Lock> = {
  private: Lock, team: Users, org: Globe, template: LayoutGrid,
};
const inp = "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20";

function CreateModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [visibility, setVisibility] = useState<DashboardVisibility>("private");
  const mut = useMutation({
    mutationFn: () => createDashboard({ title, visibility }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["dashboards"] }); onClose(); },
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">New dashboard</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X size={15} /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="Q3 Performance" className={inp} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Visibility</label>
            <div className="flex gap-2">
              {(["private", "team", "org"] as DashboardVisibility[]).map((v) => (
                <button key={v} onClick={() => setVisibility(v)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                    visibility === v ? "border-violet-300 bg-violet-50 text-violet-700" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                  }`}>{v}</button>
              ))}
            </div>
          </div>
          {mut.error && <p className="text-sm text-red-500">{(mut.error as Error).message}</p>}
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button disabled={!title || mut.isPending} onClick={() => mut.mutate()}
              className="flex-1 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
              {mut.isPending ? "Creating…" : "Create"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DashboardCard({ d }: { d: Dashboard }) {
  const qc = useQueryClient();
  const del = useMutation({ mutationFn: () => deleteDashboard(d.id), onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboards"] }) });
  const Vis = VIS_ICON[d.visibility];
  return (
    <div className="group rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-all hover:border-violet-200 hover:shadow-md">
      <div className="flex items-start justify-between">
        <Link href={`/dashboards/${d.id}`} className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900 group-hover:text-violet-600">{d.title}</p>
          {d.description && <p className="mt-0.5 line-clamp-2 text-xs text-gray-400">{d.description}</p>}
        </Link>
        <button onClick={() => del.mutate()} disabled={del.isPending}
          className="rounded p-1 text-gray-300 opacity-0 hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 disabled:opacity-50"><Trash2 size={13} /></button>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs capitalize text-gray-500"><Vis size={10} /> {d.visibility}</span>
        <Link href={`/dashboards/${d.id}`} className="flex items-center gap-0.5 text-xs font-medium text-violet-600 hover:underline">Open <ArrowRight size={11} /></Link>
      </div>
    </div>
  );
}

export default function DashboardsPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const { data: dashboards, isLoading } = useQuery({ queryKey: ["dashboards"], queryFn: listDashboards });

  return (
    <div className="space-y-5">
      {createOpen && <CreateModal onClose={() => setCreateOpen(false)} />}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">My Dashboards</h2>
          <p className="mt-0.5 text-sm text-gray-400">Build custom analytics views with drag-free widgets.</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700">
          <Plus size={14} /> New dashboard
        </button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[...Array(3)].map((_, i) => <div key={i} className="h-32 animate-pulse rounded-xl bg-gray-100" />)}</div>
      ) : !dashboards?.length ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-24">
          <LayoutGrid size={28} className="text-gray-300" />
          <p className="text-sm text-gray-400">No dashboards yet.</p>
          <button onClick={() => setCreateOpen(true)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">Create your first dashboard</button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {dashboards.map((d) => <DashboardCard key={d.id} d={d} />)}
        </div>
      )}
    </div>
  );
}
