"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Megaphone, DollarSign, Bell,
  Users, BarChart3, Calendar, Settings, LogOut, Zap, Boxes,
} from "lucide-react";
// Phase-2+ nav icons (LayoutGrid, Radio, Plug, Rocket) removed while those
// sections are hidden — re-add when restoring the commented NAV items.
import { signOut } from "@/lib/api";

const NAV = [
  { label: "Dashboard",     href: "/dashboard",     icon: LayoutDashboard },
  { label: "Spaces",        href: "/spaces",        icon: Boxes },
  { label: "Campaigns",     href: "/campaigns",     icon: Megaphone },
  { label: "Budgets",       href: "/budgets",       icon: DollarSign },
  { label: "Influencers",   href: "/influencers",   icon: Users },
  { label: "Analytics",     href: "/analytics",     icon: BarChart3 },
  { label: "Media Plans",   href: "/media-plans",   icon: Calendar },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Settings",      href: "/settings",      icon: Settings },
  // ── Hidden for Phase 1 (deferred to Phase 2+ per the Spaces plan). ──
  // Pages remain built and reachable by direct URL; restore here when ready.
  // { label: "Dashboards",     href: "/dashboards",   icon: LayoutGrid },
  // { label: "Social",         href: "/social",       icon: Radio },
  // { label: "Integrations",   href: "/integrations", icon: Plug },
  // { label: "Getting Started", href: "/onboarding",  icon: Rocket },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <aside className="flex h-full w-60 flex-col bg-[#1e1f26]">
      {/* Logo */}
      <div className="flex h-14 items-center gap-2.5 px-5 border-b border-white/5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600">
          <Zap size={14} className="text-white" />
        </div>
        <span className="text-sm font-semibold text-white tracking-tight">ORKA</span>
        <span className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-400 ring-1 ring-violet-400/30">
          Beta
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5 scrollbar-thin">
        {NAV.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
                active
                  ? "bg-violet-600/20 text-violet-300"
                  : "text-[#9ca3b0] hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon size={15} className={active ? "text-violet-400" : ""} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Sign out */}
      <div className="border-t border-white/5 p-2">
        <button
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#9ca3b0] hover:bg-white/5 hover:text-white transition-colors"
        >
          <LogOut size={15} />
          Sign out
        </button>
      </div>
    </aside>
  );
}
