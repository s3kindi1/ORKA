"use client";

import { useMutation } from "@tanstack/react-query";
import { Sparkles, Loader2, CheckCircle2 } from "lucide-react";
import { useState, useEffect } from "react";
import { seedDemoData } from "@/lib/api";
import { OnboardingChecklist } from "@/components/onboarding/checklist";

export default function OnboardingPage() {
  const [toast, setToast] = useState<string | null>(null);
  const demo = useMutation({
    mutationFn: seedDemoData,
    onSuccess: () => setToast("Demo data seeding started — refresh in a moment."),
    onError: (e: Error) => setToast(e.message),
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Getting Started</h2>
        <p className="mt-0.5 text-sm text-gray-400">Complete these steps to get the most out of ORKA.</p>
      </div>

      <OnboardingChecklist />

      {/* Demo data */}
      <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-violet-50 p-2 text-violet-600"><Sparkles size={16} /></span>
          <div>
            <p className="text-sm font-medium text-gray-900">Explore with demo data</p>
            <p className="text-xs text-gray-400">Seed labelled sample campaigns &amp; data (excluded from real analytics).</p>
          </div>
        </div>
        <button onClick={() => demo.mutate()} disabled={demo.isPending}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors">
          {demo.isPending ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Seed demo data
        </button>
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-800 shadow-lg">
          <CheckCircle2 size={15} className="text-emerald-500" /> {toast}
        </div>
      )}
    </div>
  );
}
