"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Plus } from "lucide-react";
import Sidebar from "./Sidebar";
import { getHealth } from "../lib/api";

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
    title: "Soil Test Records",
    subtitle: "Historical repository of soil chemical properties and field measurements",
  },
  "/images": {
    title: "Soil Vision Gallery",
    subtitle: "Original captures, 224x224 preprocessed datasets, and computer-vision color breakdowns",
  },
  "/settings": {
    title: "Platform Configuration",
    subtitle: "Backend services, database connectivity, storage partitions, and security settings",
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

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex">
      <Sidebar open={open} onClose={() => setOpen(false)} />

      <div className="flex-1 md:pl-72 flex flex-col min-h-screen">
        {/* Modern Sticky Top App Bar */}
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 md:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open mobile navigation"
            >
              <Menu size={20} />
            </button>
            <div>
              <h1 className="text-lg md:text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                {currentMeta.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 font-medium line-clamp-1 max-w-xl">
                {currentMeta.subtitle}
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
                  ? "System Online"
                  : backendHealth?.status === "offline"
                  ? "Backend Offline"
                  : "Connecting..."}
              </span>
            </div>

            {/* Quick action: New Assessment */}
            {pathname !== "/analysis" && (
              <Link
                href="/analysis"
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:from-emerald-700 hover:to-teal-700 transition-all hover:shadow"
              >
                <Plus size={15} />
                <span className="hidden sm:inline">New Assessment</span>
              </Link>
            )}

            {/* User Avatar Chip */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white shadow-sm">
                AG
              </div>
              <div className="hidden lg:block text-left text-xs">
                <p className="font-bold text-slate-800 leading-tight">Agronomist Pro</p>
                <p className="text-[11px] text-slate-400 font-medium">Field Operations</p>
              </div>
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
