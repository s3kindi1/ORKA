"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Megaphone,
  DollarSign,
  Bell,
  Users,
  BarChart3,
  Calendar,
  Settings,
  LogOut,
  Zap,
} from "lucide-react";
import { signOut } from "@/lib/api";

const NAV = [
  { label: "Dashboard",    href: "/dashboard",     icon: LayoutDashboard },
  { label: "Campaigns",    href: "/campaigns",     icon: Megaphone },
  { label: "Budgets",      href: "/budgets",       icon: DollarSign },
  { label: "Influencers",  href: "/influencers",   icon: Users },
  { label: "Analytics",   href: "/analytics",     icon: BarChart3 },
  { label: "Media Plans",  href: "/media-plans",   icon: Calendar },
  { label: "Notifications",href: "/notifications", icon: Bell },
  { label: "Settings",     href: "/settings",      icon: Settings },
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
    <aside className="flex h-full w-60 flex-col border-r border-slate-800 bg-slate-900">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600">
          <Zap size={16} className="text-white" />
        </div>
        <span className="text-sm font-semibold text-white">ORKA</span>
        <span className="ml-auto rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-violet-400 ring-1 ring-violet-400/30">
          Beta
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-2">
        {NAV.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-violet-600/20 text-violet-300"
                  : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
              }`}
            >
              <Icon size={16} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Sign out */}
      <div className="border-t border-slate-800 p-2">
        <button
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </aside>
  );
}
