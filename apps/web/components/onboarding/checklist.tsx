"use client";

import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  User, Building2, UserPlus, Megaphone, Plug, Check, ArrowRight, X,
  Rocket, type LucideIcon,
} from "lucide-react";
import {
  getOnboarding, completeOnboardingStep, skipOnboardingStep, skipAllOnboarding,
  type OnboardingProgress,
} from "@/lib/api";

// Step catalog — IDs match the backend default checklist (_DEFAULT_STEPS).
export const ONBOARDING_STEPS: {
  id: string; label: string; description: string; href: string; icon: LucideIcon;
}[] = [
  { id: "profile", label: "Complete your profile", description: "Add your name and job title.", href: "/settings", icon: User },
  { id: "org", label: "Set up your organisation", description: "Branding, timezone, and language.", href: "/settings", icon: Building2 },
  { id: "invite", label: "Invite a teammate", description: "Collaborate with your team.", href: "/settings", icon: UserPlus },
  { id: "campaign", label: "Create your first campaign", description: "Start planning your marketing.", href: "/campaigns", icon: Megaphone },
  { id: "integration", label: "Connect an integration", description: "Pull in live platform data.", href: "/integrations", icon: Plug },
];

function progressPct(p: OnboardingProgress): number {
  const done = new Set([...p.completed_steps, ...p.skipped_steps]);
  return Math.round((ONBOARDING_STEPS.filter((s) => done.has(s.id)).length / ONBOARDING_STEPS.length) * 100);
}

// ── Progress ring ─────────────────────────────────────────────────────

function Ring({ pct, size = 44 }: { pct: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ede9fe" strokeWidth="4" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#7c3aed" strokeWidth="4"
        strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c} strokeLinecap="round" />
    </svg>
  );
}

// ── Full checklist (page) ─────────────────────────────────────────────

export function OnboardingChecklist() {
  const qc = useQueryClient();
  const { data: progress, isLoading } = useQuery({ queryKey: ["onboarding"], queryFn: getOnboarding });

  const complete = useMutation({
    mutationFn: completeOnboardingStep,
    onSuccess: (p) => qc.setQueryData(["onboarding"], p),
  });
  const skip = useMutation({
    mutationFn: skipOnboardingStep,
    onSuccess: (p) => qc.setQueryData(["onboarding"], p),
  });
  const skipAll = useMutation({
    mutationFn: skipAllOnboarding,
    onSuccess: (p) => qc.setQueryData(["onboarding"], p),
  });

  if (isLoading || !progress) {
    return <div className="h-72 animate-pulse rounded-xl bg-gray-100" />;
  }

  const completed = new Set(progress.completed_steps);
  const skipped = new Set(progress.skipped_steps);
  const pct = progressPct(progress);
  const allDone = progress.status === "completed";

  return (
    <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <div className="flex items-center gap-3">
          <Ring pct={pct} />
          <div>
            <h3 className="text-sm font-semibold text-gray-900">{allDone ? "You're all set! 🎉" : "Getting started"}</h3>
            <p className="text-xs text-gray-400">{pct}% complete</p>
          </div>
        </div>
        {progress.status === "in_progress" && (
          <button onClick={() => skipAll.mutate()} disabled={skipAll.isPending}
            className="text-xs font-medium text-gray-400 hover:text-gray-600 disabled:opacity-50">
            Skip all
          </button>
        )}
      </div>

      <div className="divide-y divide-gray-50">
        {ONBOARDING_STEPS.map((step) => {
          const isDone = completed.has(step.id);
          const isSkipped = skipped.has(step.id);
          return (
            <div key={step.id} className="flex items-center gap-4 px-5 py-3.5">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                isDone ? "bg-emerald-100 text-emerald-600" : isSkipped ? "bg-gray-100 text-gray-300" : "bg-violet-50 text-violet-500"
              }`}>
                {isDone ? <Check size={15} /> : <step.icon size={15} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${isDone ? "text-gray-400 line-through" : isSkipped ? "text-gray-400" : "text-gray-900"}`}>
                  {step.label}
                </p>
                <p className="text-xs text-gray-400">{isSkipped ? "Skipped" : step.description}</p>
              </div>
              {!isDone && !isSkipped && (
                <div className="flex shrink-0 items-center gap-2">
                  <Link href={step.href}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-700">
                    Go <ArrowRight size={11} />
                  </Link>
                  <button onClick={() => complete.mutate(step.id)} title="Mark done"
                    className="rounded-lg border border-gray-200 p-1 text-gray-400 hover:bg-gray-50 hover:text-emerald-600"><Check size={13} /></button>
                  <button onClick={() => skip.mutate(step.id)} title="Skip"
                    className="rounded-lg border border-gray-200 p-1 text-gray-300 hover:bg-gray-50 hover:text-gray-500"><X size={13} /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Compact dashboard card ────────────────────────────────────────────

export function OnboardingCard() {
  const { data: progress } = useQuery({ queryKey: ["onboarding"], queryFn: getOnboarding });
  if (!progress || progress.status !== "in_progress") return null;

  const pct = progressPct(progress);
  const done = new Set([...progress.completed_steps, ...progress.skipped_steps]);
  const next = ONBOARDING_STEPS.find((s) => !done.has(s.id));

  return (
    <Link href="/onboarding"
      className="flex items-center gap-4 rounded-xl border border-violet-200 bg-gradient-to-r from-violet-50 to-white p-4 shadow-sm transition-all hover:shadow-md">
      <Ring pct={pct} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-900"><Rocket size={13} className="text-violet-500" /> Finish setting up ORKA</p>
        <p className="mt-0.5 text-xs text-gray-500">{next ? `Next: ${next.label}` : "Almost done"} · {pct}% complete</p>
      </div>
      <ArrowRight size={16} className="shrink-0 text-violet-400" />
    </Link>
  );
}
