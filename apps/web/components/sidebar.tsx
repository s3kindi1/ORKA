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
    <aside className="flex h-full w-60 flex-col border-r border-gray-200 bg-white">
      {/* Logo */}
      <div className="flex h-14 items-center gap-2.5 px-5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gray-900">
          <Zap size={14} className="text-white" />
        </div>
        <span className="text-[15px] font-semibold text-gray-900">ORKA</span>
        <span className="ml-auto rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gray-500 ring-1 ring-gray-200">
          Beta
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5 scrollbar-thin">
        {NAV.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-gray-100 text-gray-950"
                  : "text-gray-500 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <Icon size={16} className={active ? "text-blue-600" : "text-gray-400"} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Sign out */}
      <div className="p-2.5">
        <button
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900"
        >
          <LogOut size={16} className="text-gray-400" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
