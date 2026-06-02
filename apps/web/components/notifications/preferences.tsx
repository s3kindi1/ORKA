"use client";

import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Settings2, ChevronDown, Megaphone, DollarSign, FileText,
  Sparkles, Radio, Cog, Check, Loader2, Moon, type LucideIcon,
} from "lucide-react";
import {
  getNotificationPreferences, updateNotificationPreferences,
  type NotificationChannelPref,
} from "@/lib/api";

// Categories match the backend NotificationCategory enum.
const CATEGORIES: { key: string; label: string; icon: LucideIcon }[] = [
  { key: "campaign", label: "Campaigns", icon: Megaphone },
  { key: "budget", label: "Budgets", icon: DollarSign },
  { key: "report", label: "Reports", icon: FileText },
  { key: "ai", label: "AI Insights", icon: Sparkles },
  { key: "social", label: "Social", icon: Radio },
  { key: "system", label: "System", icon: Cog },
];

// Missing/unset category → enabled by default.
function pref(
  prefs: Record<string, NotificationChannelPref>,
  key: string,
): NotificationChannelPref {
  return prefs[key] ?? { in_app: true, email: true };
}

function Checkbox({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <button
      onClick={onChange}
      className={`flex h-5 w-5 items-center justify-center rounded border transition-colors ${
        checked ? "border-violet-600 bg-violet-600 text-white" : "border-gray-300 bg-white hover:border-gray-400"
      }`}
      role="checkbox"
      aria-checked={checked}
    >
      {checked && <Check size={12} />}
    </button>
  );
}

export function NotificationPreferences() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, NotificationChannelPref>>({});
  const [quietStart, setQuietStart] = useState("");
  const [quietEnd, setQuietEnd] = useState("");
  const [saved, setSaved] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["notification-preferences"],
    queryFn: getNotificationPreferences,
  });

  // Seed local editing state once the server values arrive.
  useEffect(() => {
    if (!data) return;
    setDraft(data.preferences ?? {});
    setQuietStart(data.quiet_hours_start?.slice(0, 5) ?? "");
    setQuietEnd(data.quiet_hours_end?.slice(0, 5) ?? "");
  }, [data]);

  const save = useMutation({
    mutationFn: () =>
      updateNotificationPreferences({
        preferences: CATEGORIES.reduce<Record<string, NotificationChannelPref>>((acc, c) => {
          acc[c.key] = pref(draft, c.key);
          return acc;
        }, {}),
        quiet_hours_start: quietStart || null,
        quiet_hours_end: quietEnd || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notification-preferences"] });
      setSaved(true);
    },
  });

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  function toggle(cat: string, channel: keyof NotificationChannelPref) {
    const cur = pref(draft, cat);
    setDraft({ ...draft, [cat]: { ...cur, [channel]: !cur[channel] } });
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left"
      >
        <div className="flex items-center gap-2">
          <Settings2 size={14} className="text-gray-400" />
          <h3 className="text-sm font-semibold text-gray-800">Notification preferences</h3>
        </div>
        <ChevronDown size={15} className={`text-gray-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="border-t border-gray-100 p-5">
          {isLoading ? (
            <p className="text-sm text-gray-400">Loading…</p>
          ) : (
            <>
              {/* Category × channel grid */}
              <div className="overflow-hidden rounded-lg border border-gray-100">
                <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-8 bg-gray-50 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                  <span>Category</span>
                  <span className="w-12 text-center">In-App</span>
                  <span className="w-12 text-center">Email</span>
                </div>
                {CATEGORIES.map((c) => {
                  const p = pref(draft, c.key);
                  return (
                    <div key={c.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-8 border-t border-gray-50 px-4 py-2.5">
                      <span className="flex items-center gap-2 text-sm text-gray-700">
                        <c.icon size={14} className="text-gray-400" />
                        {c.label}
                      </span>
                      <span className="flex w-12 justify-center">
                        <Checkbox checked={p.in_app} onChange={() => toggle(c.key, "in_app")} />
                      </span>
                      <span className="flex w-12 justify-center">
                        <Checkbox checked={p.email} onChange={() => toggle(c.key, "email")} />
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Quiet hours */}
              <div className="mt-5">
                <div className="mb-2 flex items-center gap-2">
                  <Moon size={13} className="text-gray-400" />
                  <h4 className="text-sm font-medium text-gray-700">Quiet hours</h4>
                  <span className="text-xs text-gray-400">No emails during this window</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="time"
                    value={quietStart}
                    onChange={(e) => setQuietStart(e.target.value)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                  <span className="text-sm text-gray-400">to</span>
                  <input
                    type="time"
                    value={quietEnd}
                    onChange={(e) => setQuietEnd(e.target.value)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                  />
                  {(quietStart || quietEnd) && (
                    <button
                      onClick={() => { setQuietStart(""); setQuietEnd(""); }}
                      className="text-xs font-medium text-gray-400 hover:text-gray-600"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Save */}
              <div className="mt-5 flex items-center gap-3">
                <button
                  onClick={() => save.mutate()}
                  disabled={save.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 transition-colors"
                >
                  {save.isPending ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  Save preferences
                </button>
                {saved && <span className="text-sm font-medium text-emerald-600">Saved</span>}
                {save.error && <span className="text-sm text-red-500">{(save.error as Error).message}</span>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
