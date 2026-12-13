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
  LogOut,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AuthUser, authApi, getHealth } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useRouter } from "next/navigation";

const navigationItems = [
  {
    href: "/dashboard",
    labelKey: "nav_dashboard",
    icon: BarChart3,
    badge: null,
  },
  {
    href: "/analysis",
    labelKey: "nav_analysis",
    icon: FlaskConical,
    badge: "AI Pro",
  },
  {
    href: "/records",
    labelKey: "nav_records",
    icon: TableProperties,
    badge: null,
  },
  {
    href: "/images",
    labelKey: "nav_images",
    icon: Images,
    badge: null,
  },
  {
    href: "/settings",
    labelKey: "nav_settings",
    icon: Settings,
    badge: null,
  },
  {
    href: "/admin/users",
    labelKey: "nav_admin",
    icon: Users,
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
  const { t, tx } = useI18n();
  const [healthy, setHealthy] = useState<boolean | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const router = useRouter();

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

  useEffect(() => {
    let active = true;
    authApi.me().then((account) => { if (active) setUser(account); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function signOut() {
    try { await authApi.logout(); } finally { router.replace("/login"); }
  }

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
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#174b35] text-white transition-transform group-hover:scale-[1.03]">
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
                {tx("Soil Intelligence Platform")}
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
            {tx("Navigation Menu")}
          </div>
          <nav className="space-y-1.5">
            {navigationItems.filter((item) => item.href !== "/admin/users" || user?.roles.includes("ADMIN")).map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`group flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-semibold transition-all ${
                    active
                      ? "bg-emerald-50 text-emerald-900 border border-emerald-200/70"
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
                    <span>{t(item.labelKey)}</span>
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
          <div className="mt-8 rounded-xl border border-emerald-100 bg-[#f5f8f4] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <Sparkles size={14} className="text-emerald-600" />
              <span>{tx("Smart Recommendation")}</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              {tx("Lab measurements power nutrient guidance. Image tools add color and texture context.")}
            </p>
            <Link
              href="/analysis"
              onClick={onClose}
              className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800"
            >
              {tx("Run Instant Analysis")} &rarr;
            </Link>
          </div>
        </div>

        {/* Live System Status & User Card in Sidebar Footer */}
        <div className="border-t border-slate-100 p-4">
          <div className="mb-3 flex items-center gap-3 px-1">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-950">
              {(user?.full_name || "SS").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-800">{user?.full_name || tx("Verified account")}</p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">{user?.roles[0] || tx("Signed in")}</p>
            </div>
            <button type="button" onClick={() => void signOut()} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label={tx("Sign out")} title={tx("Sign out")}><LogOut size={16} /></button>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/60">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                <Database size={13} className="text-slate-400" /> {tx("Engine Status")}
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
                  ? tx("Connected")
                  : healthy === false
                  ? tx("Offline")
                  : tx("Checking...")}
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-500 flex justify-between">
              <span>{tx("FastAPI & Postgres")}</span>
              <span className="font-mono text-slate-400">v1.0.0</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
