"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ChevronRight,
  Database,
  FlaskConical,
  Images,
  Leaf,
  Settings,
  Sparkles,
  TableProperties,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { getHealth } from "../lib/api";

const navigationItems = [
  {
    href: "/dashboard",
    label: "Dashboard Overview",
    icon: BarChart3,
    badge: null,
  },
  {
    href: "/analysis",
    label: "AI Soil Analysis",
    icon: FlaskConical,
    badge: "AI Pro",
  },
  {
    href: "/records",
    label: "Soil Test Records",
    icon: TableProperties,
    badge: null,
  },
  {
    href: "/images",
    label: "Soil Vision Gallery",
    icon: Images,
    badge: null,
  },
  {
    href: "/settings",
    label: "System Settings",
    icon: Settings,
    badge: null,
  },
];

export default function Sidebar({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const [healthy, setHealthy] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    getHealth()
      .then((data) => {
        if (active) setHealthy(data.status === "healthy");
      })
      .catch(() => {
        if (active) setHealthy(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      {open && (
        <div
          role="presentation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm transition-opacity md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-slate-200/80 bg-white transition-transform duration-300 ease-in-out md:z-40 md:translate-x-0 ${
          open ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        {/* App Branding Header */}
        <div className="flex h-20 items-center justify-between border-b border-slate-100 px-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-3 group"
            onClick={onClose}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md shadow-emerald-500/20 transition-transform group-hover:scale-105">
              <Leaf size={22} className="stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-900 tracking-tight text-lg">
                  SoilSense
                </span>
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                  AI
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500">
                Soil Intelligence Platform
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 md:hidden"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Navigation Menu
          </div>
          <nav className="space-y-1.5">
            {navigationItems.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`group flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-semibold transition-all ${
                    active
                      ? "bg-gradient-to-r from-emerald-50 to-teal-50/60 text-emerald-700 shadow-sm border border-emerald-200/60"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      size={19}
                      className={`transition-colors ${
                        active
                          ? "text-emerald-600"
                          : "text-slate-400 group-hover:text-slate-600"
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.badge ? (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-100/90 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <Sparkles size={10} /> {item.badge}
                    </span>
                  ) : active ? (
                    <div className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  ) : (
                    <ChevronRight
                      size={14}
                      className="text-slate-300 opacity-0 transition-opacity group-hover:opacity-100"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Quick AI Diagnostics Banner */}
          <div className="mt-8 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <Sparkles size={14} className="text-emerald-600" />
              <span>Smart Recommendation</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              ML algorithms analyze NPK, pH & visual texture to generate custom crop advisories.
            </p>
            <Link
              href="/analysis"
              onClick={onClose}
              className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800"
            >
              Run Instant Analysis &rarr;
            </Link>
          </div>
        </div>

        {/* Live System Status & User Card in Sidebar Footer */}
        <div className="border-t border-slate-100 p-4">
          <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/60">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                <Database size={13} className="text-slate-400" /> Engine Status
              </span>
              <span
                className={`flex items-center gap-1 font-bold ${
                  healthy === true
                    ? "text-emerald-600"
                    : healthy === false
                    ? "text-rose-600"
                    : "text-amber-500"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    healthy === true
                      ? "bg-emerald-500 animate-pulse"
                      : healthy === false
                      ? "bg-rose-500"
                      : "bg-amber-400"
                  }`}
                />
                {healthy === true
                  ? "Connected"
                  : healthy === false
                  ? "Offline"
                  : "Checking..."}
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500 flex justify-between">
              <span>FastAPI & Postgres</span>
              <span className="font-mono text-slate-400">v1.0.0</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
