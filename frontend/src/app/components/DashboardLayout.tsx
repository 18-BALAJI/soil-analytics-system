"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, Plus } from "lucide-react";
import LanguagePicker from "./LanguagePicker";
import Sidebar from "./Sidebar";
import { AuthUser, authApi, getHealth } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useRouter } from "next/navigation";

const pageTitles: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": {
    title: "Executive Soil Intelligence",
    subtitle: "Real-time field analytics, soil health indices, and macronutrient benchmarks",
  },
  "/analysis": {
    title: "AI Soil Health Diagnostic",
    subtitle: "Laboratory input analysis, computer vision texture parsing, and crop recommendation engine",
  },
  "/records": {
    title: "Soil Test Repository",
    subtitle: "Search, manage, and export complete field laboratory measurements and historical trends",
  },
  "/images": {
    title: "Soil Vision Gallery",
    subtitle: "Preprocessed 224x224 soil image tensors and visual inspection tools",
  },
  "/settings": {
    title: "Platform Settings & Architecture",
    subtitle: "System configuration, database connectivity, and telemetry endpoints",
  },
  "/admin/users": {
    title: "Users and permissions",
    subtitle: "Account status, roles, and access control",
  },
};

export default function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [open, setOpen] = useState(false);
  const [backendHealth, setBackendHealth] = useState<{
    status: string;
    database: string;
  } | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const { t, tx } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);

  const currentMeta = pageTitles[pathname] || {
    title: "SoilSense AI",
    subtitle: "Agricultural soil intelligence and advisory system",
  };

  useEffect(() => {
    let active = true;
    getHealth()
      .then((data) => {
        if (active) setBackendHealth(data);
      })
      .catch(() => {
        if (active) setBackendHealth({ status: "offline", database: "disconnected" });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    authApi.me().then((account) => {
      if (active) setUser(account);
    }).catch(() => {
      if (active) router.replace("/login");
    });
    return () => { active = false; };
  }, [router]);

  async function signOut() {
    try { await authApi.logout(); } finally { router.replace("/login"); }
  }

  return (
    <div className="min-h-screen bg-[#f5f7f3] text-slate-900 flex">
      <Sidebar open={open} onClose={() => setOpen(false)} />

      <div className="flex-1 md:pl-72 flex flex-col min-h-screen">
        {/* Modern Sticky Top App Bar */}
        <header className="sticky top-0 z-30 flex min-h-20 py-2 items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open mobile navigation"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg md:text-xl font-bold text-slate-900 tracking-tight leading-snug flex items-center gap-2">
                {tx(currentMeta.title)}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 font-medium line-clamp-1 max-w-xl">
                {tx(currentMeta.subtitle)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4">
            {/* Live Backend Indicator Badge */}
            <div
              className={`hidden sm:flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold border ${
                backendHealth?.status === "healthy"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : backendHealth?.status === "offline"
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : "bg-slate-100 text-slate-600 border-slate-200"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  backendHealth?.status === "healthy"
                    ? "bg-emerald-500 animate-pulse"
                    : backendHealth?.status === "offline"
                    ? "bg-rose-500"
                    : "bg-amber-400"
                }`}
              />
              <span>
                {backendHealth?.status === "healthy"
                  ? tx("System Online")
                  : backendHealth?.status === "offline"
                  ? tx("Backend Offline")
                  : tx("Connecting...")}
              </span>
            </div>

            {/* Searchable Global & Regional Language Switcher */}
            <LanguagePicker />

            {/* Quick action: New Assessment */}
            {pathname !== "/analysis" && (
              <Link
                href="/analysis"
                className="flex items-center gap-1.5 rounded-lg bg-[#174b35] px-3.5 py-2 text-xs leading-normal font-semibold whitespace-nowrap shrink-0 text-white transition-colors hover:bg-[#103c2a]"
              >
                <Plus size={15} />
                <span className="hidden sm:inline">{t("new_assessment")}</span>
              </Link>
            )}

            {/* User Avatar Chip */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#174b35] text-xs font-bold text-white shadow-sm">
                {(user?.full_name || "SS").split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toUpperCase()}
              </div>
              <div className="hidden lg:block text-left text-xs">
                <p className="max-w-36 truncate font-semibold text-slate-800 leading-tight">{user?.full_name || tx("Loading account...")}</p>
                <p className="text-[11px] text-slate-400 font-medium">{user?.roles[0] || tx("Verified account")}</p>
              </div>
              <button type="button" onClick={() => void signOut()} className="ml-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label={tx("Sign out")} title={tx("Sign out")}><LogOut size={17} /></button>
            </div>
          </div>
        </header>

        {/* Content Body */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
