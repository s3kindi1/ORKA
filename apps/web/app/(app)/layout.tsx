"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { TopNav } from "@/components/top-nav";
import { getToken } from "@/lib/api";

const TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/spaces": "Spaces",
  "/campaigns": "Campaigns",
  "/budgets": "Budgets",
  "/influencers": "Influencers",
  "/analytics": "Analytics",
  "/media-plans": "Media Plans",
  "/notifications": "Notifications",
  "/settings": "Settings",
};

function getTitle(pathname: string) {
  for (const [prefix, title] of Object.entries(TITLES)) {
    if (pathname === prefix || pathname.startsWith(prefix + "/")) return title;
  }
  return "ORKA";
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!getToken()) router.replace("/sign-in");
  }, [router]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <TopNav title={getTitle(pathname)} />
        <main className="flex-1 overflow-y-auto bg-[#f5f5f7] px-7 py-7 scrollbar-thin">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
