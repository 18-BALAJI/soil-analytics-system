"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Sprout,
} from "lucide-react";
import { AuthUser, authApi } from "../lib/api";
import { useI18n } from "../lib/i18n";

export interface SidebarProps {
  dark?: boolean;
  user?: AuthUser | null;
}

export default function Sidebar({ user }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, tx } = useI18n();

  const isAdmin = Boolean(user?.roles?.includes("ADMIN"));

  const navItems = [
    { href: "/dashboard", label: t("nav_dashboard"), icon: LayoutDashboard },
    { href: "/analysis", label: t("nav_analysis"), icon: FlaskConical },
    { href: "/records", label: t("nav_records"), icon: ClipboardList },
    { href: "/images", label: t("nav_images"), icon: Camera },
    { href: "/settings", label: t("nav_settings"), icon: Settings },
  ];

  const handleSignOut = async () => {
    try {
      await authApi.logout();
    } catch {
      // Proceed to login cleanly
    }
    router.replace("/login");
  };

  return (
    <aside className="hidden lg:flex flex-col w-[264px] shrink-0 bg-[#111B15] border-r border-[#29372D] lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 h-screen">
      {/* Unified SoilSense AI Brand */}
      <div className="h-16 px-6 flex items-center gap-3 border-b border-[#29372D] shrink-0">
        <Link href="/dashboard" className="flex items-center gap-3 min-w-0 group">
          <div className="w-9 h-9 rounded-lg bg-[#174B35] border border-[#25A56A]/35 text-[#C5A66A] flex items-center justify-center shadow-xs group-hover:bg-[#1E6044] transition-colors shrink-0">
            <Sprout className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="block text-[15px] font-semibold tracking-tight text-[#E8EEE8] truncate">
              SoilSense AI
            </span>
            <span className="block text-[11px] font-medium text-[#9BA99F] truncate">
              {tx("Soil Intelligence")}
            </span>
          </div>
        </Link>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main navigation">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D8C82]">
          {tx("Navigation")}
        </p>
        {navItems.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`ss-btn-tactile relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors ${
                active
                  ? "bg-[#174B35]/80 text-[#E8EEE8] border border-[#25A56A]/30 shadow-xs"
                  : "text-[#9BA99F] border border-transparent hover:bg-[#17241C] hover:text-[#E8EEE8]"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="w-1 h-4 rounded-full bg-[#C5A66A] shrink-0"
                />
              )}
              <Icon
                className={`w-[17px] h-[17px] shrink-0 ${
                  active ? "text-[#C5A66A]" : "text-[#7D8C82]"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        {isAdmin && (
          <div className="pt-4 mt-4 border-t border-[#29372D] space-y-1">
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D8C82]">
              {tx("Administration", { hi: "प्रशासन", kn: "ಆಡಳಿತ", ta: "நிர்வாகம்" })}
            </p>
            <Link
              href="/admin/users"
              className={`ss-btn-tactile relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium transition-colors ${
                pathname.startsWith("/admin")
                  ? "bg-[#174B35]/80 text-[#E8EEE8] border border-[#25A56A]/30 shadow-xs"
                  : "text-[#9BA99F] border border-transparent hover:bg-[#17241C] hover:text-[#E8EEE8]"
              }`}
            >
              {pathname.startsWith("/admin") && (
                <span
                  aria-hidden="true"
                  className="w-1 h-4 rounded-full bg-[#C5A66A] shrink-0"
                />
              )}
              <ShieldCheck
                className={`w-[17px] h-[17px] shrink-0 ${
                  pathname.startsWith("/admin") ? "text-[#C5A66A]" : "text-[#7D8C82]"
                }`}
              />
              <span className="truncate">
                {tx("Admin Console", { hi: "एडमिन कंसोल", kn: "ಅಡ್ಮಿನ್ ಕನ್ಸೋಲ್", ta: "நிர்வாக பணியகம்" })}
              </span>
            </Link>
          </div>
        )}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-[#29372D] shrink-0 space-y-2.5">
        {user && (
          <Link
            href="/settings"
            className="flex items-center gap-3 p-2.5 rounded-xl bg-[#17241C] hover:bg-[#1D2D23] border border-[#29372D] transition-colors"
          >
            <div className="w-9 h-9 rounded-full bg-[#174B35] border border-[#C5A66A]/40 text-[#E8EEE8] text-xs font-bold flex items-center justify-center shrink-0">
              {user.full_name
                .split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase())
                .join("") || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#E8EEE8] truncate">{user.full_name}</p>
              <p className="text-[11px] text-[#9BA99F] truncate">{user.email || user.roles[0]}</p>
            </div>
          </Link>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          className="ss-btn-tactile w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#29372D] bg-[#0D1410] hover:bg-[#2D1416] hover:border-[#5B272A] hover:text-[#E58A8A] text-xs font-semibold text-[#C7D4C9]"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{tx("Sign out", { hi: "साइन आउट", kn: "ಸೈನ್ ಔಟ್", ta: "வெளியேறு" })}</span>
        </button>
      </div>
    </aside>
  );
}
