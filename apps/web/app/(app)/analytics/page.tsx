"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileText, FileSpreadsheet, Presentation, Download, Loader2,
  AlertTriangle, CheckCircle2, Clock, BarChart3, type LucideIcon,
} from "lucide-react";
import { listReports, createReport, type ReportJob, type ReportFormat } from "@/lib/api";
import { timeAgo } from "@/lib/format";

// ── Format + report-type config ───────────────────────────────────────

const FORMATS: { key: ReportFormat; label: string; icon: LucideIcon }[] = [
  { key: "pdf", label: "PDF", icon: FileText },
  { key: "excel", label: "Excel", icon: FileSpreadsheet },
  { key: "pptx", label: "PowerPoint", icon: Presentation },
];

const REPORT_TYPES = [
  { key: "campaign_summary", label: "Campaign Summary" },
  { key: "budget_overview", label: "Budget Overview" },
  { key: "influencer_performance", label: "Influencer Performance" },
];

const STATUS_BADGE: Record<ReportJob["status"], { cls: string; icon: LucideIcon; label: string }> = {
  pending: { cls: "bg-gray-100 text-gray-600", icon: Clock, label: "Queued" },
  running: { cls: "bg-sky-100 text-sky-700", icon: Loader2, label: "Generating" },
  completed: { cls: "bg-emerald-100 text-emerald-700", icon: CheckCircle2, label: "Ready" },
  failed: { cls: "bg-red-100 text-red-700", icon: AlertTriangle, label: "Failed" },
};

const FORMAT_META: Record<ReportFormat, { ext: string; icon: LucideIcon }> = {
  pdf: { ext: "pdf", icon: FileText },
  excel: { ext: "xlsx", icon: FileSpreadsheet },
  pptx: { ext: "pptx", icon: Presentation },
};

// ── Job row ───────────────────────────────────────────────────────────

function JobRow({ job }: { job: ReportJob }) {
  const badge = STATUS_BADGE[job.status];
  const meta = FORMAT_META[job.format];
  const Icon = meta.icon;

  return (
    <div className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-gray-50">
      <span className="shrink-0 rounded-lg bg-violet-50 p-2 text-violet-600">
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-gray-900">{job.format.toUpperCase()} export</p>
        <p className="text-xs text-gray-400">Requested {timeAgo(job.created_at)}</p>
      </div>

      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}>
        <badge.icon size={11} className={job.status === "running" ? "animate-spin" : ""} />
        {badge.label}
      </span>

      {job.status === "completed" && job.download_url ? (
        <a
          href={job.download_url}
          download={`orka-${job.format}-${job.id.slice(0, 8)}.${meta.ext}`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 transition-colors"
        >
          <Download size={12} /> Download
        </a>
      ) : job.status === "failed" ? (
        <span className="shrink-0 text-xs text-red-500" title={job.error_detail ?? ""}>Error</span>
      ) : (
        <span className="w-[92px] shrink-0" />
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export default function AnalyticsPage() {
  const qc = useQueryClient();
  const [format, setFormat] = useState<ReportFormat>("pdf");
  const [reportType, setReportType] = useState(REPORT_TYPES[0]!.key);

  const { data: jobs, isLoading } = useQuery({
    queryKey: ["reports"],
    queryFn: listReports,
    // Poll only while a job is still being generated, then stop.
    refetchInterval: (q) => {
      const data = q.state.data as ReportJob[] | undefined;
      const active = data?.some((j) => j.status === "pending" || j.status === "running");
      return active ? 2000 : false;
    },
  });

  const create = useMutation({
    mutationFn: () => createReport({ format, parameters: { report_type: reportType } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }),
  });

  const sorted = [...(jobs ?? [])].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Analytics &amp; Reports</h2>
        <p className="mt-0.5 text-sm text-gray-400">Generate and download campaign reports.</p>
      </div>

      {/* Export builder */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3.5">
          <BarChart3 size={14} className="text-gray-400" />
          <h3 className="text-sm font-semibold text-gray-800">New export</h3>
        </div>
        <div className="space-y-4 p-5">
          {/* Report type */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-400">Report</label>
            <div className="flex flex-wrap gap-2">
              {REPORT_TYPES.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setReportType(t.key)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    reportType === t.key ? "bg-violet-600 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Format */}
          <div>
            <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-400">Format</label>
            <div className="flex flex-wrap gap-2">
              {FORMATS.map((f) => (
                <button
                  key={f.key}
                  onClick={() => setFormat(f.key)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    format === f.key
                      ? "border-violet-300 bg-violet-50 text-violet-700"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  <f.icon size={14} />
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {create.error && (
            <p className="flex items-center gap-1.5 text-sm text-red-500">
              <AlertTriangle size={13} /> {(create.error as Error).message}
            </p>
          )}

          <button
            onClick={() => create.mutate()}
            disabled={create.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors"
          >
            {create.isPending ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            {create.isPending ? "Queuing…" : "Generate export"}
          </button>
        </div>
      </div>

      {/* Job history */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="border-b border-gray-100 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-gray-800">Export history</h3>
        </div>
        <div className="divide-y divide-gray-50">
          {isLoading && <p className="px-5 py-8 text-center text-sm text-gray-400">Loading…</p>}
          {!isLoading && sorted.length === 0 && (
            <p className="px-5 py-10 text-center text-sm text-gray-400">No exports yet. Generate one above.</p>
          )}
          {sorted.map((job) => <JobRow key={job.id} job={job} />)}
        </div>
      </div>
    </div>
  );
}
