"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Camera,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sprout,
  X,
} from "lucide-react";
import { AuthUser, authApi } from "../lib/api";
import { useI18n } from "../lib/i18n";
import LanguagePicker from "./LanguagePicker";
import ThemeToggle from "./ThemeToggle";

export default function Topbar({
  title,
  user,
  actions,
}: {
  title?: string;
  user?: AuthUser | null;
  actions?: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, tx } = useI18n();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isAdmin = Boolean(user?.roles?.includes("ADMIN"));

  const navItems = [
    { href: "/dashboard", label: t("nav_dashboard"), icon: LayoutDashboard },
    { href: "/analysis", label: t("nav_analysis"), icon: FlaskConical },
    { href: "/records", label: t("nav_records"), icon: ClipboardList },
    { href: "/images", label: t("nav_images"), icon: Camera },
    { href: "/settings", label: t("nav_settings"), icon: Settings },
  ];

  const handleSignOut = async () => {
    setDrawerOpen(false);
    try {
      await authApi.logout();
    } catch {
      // Redirect cleanly
    }
    router.replace("/login");
  };

  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-[#090E0B]/88 backdrop-blur-lg border-b border-[#29372D]">
        <div className="max-w-[1440px] w-full mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-lg bg-[#111B15] border border-[#29372D] flex items-center justify-center text-[#E8EEE8] hover:bg-[#17241C] shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <Link href="/dashboard" className="lg:hidden flex items-center gap-2 shrink-0">
              <div className="w-8 h-8 rounded-lg bg-[#174B35] border border-[#25A56A]/35 text-[#C5A66A] flex items-center justify-center">
                <Sprout className="w-4 h-4" />
              </div>
              <span className="text-sm font-semibold tracking-tight text-[#E8EEE8]">
                SoilSense AI
              </span>
            </Link>
            {title && (
              <span className="hidden lg:inline-flex items-center text-sm font-medium text-[#C7D4C9] truncate">
                {title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {actions}
            <ThemeToggle />
            <LanguagePicker />
            <Link
              href="/analysis"
              className="ss-btn-tactile hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/35 text-[#E8EEE8] text-xs font-semibold shadow-xs"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#C5A66A]" />
              <span>{tx("New Analysis")}</span>
            </Link>
            {user && (
              <Link
                href="/settings"
                title={user.full_name}
                className="lg:hidden w-8 h-8 rounded-full bg-[#174B35] border border-[#C5A66A]/40 text-[#E8EEE8] text-xs font-bold flex items-center justify-center shrink-0"
              >
                {user.full_name
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase())
                  .join("") || "U"}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Slide-out Drawer */}
      {drawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-[#050806]/75 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#111B15] border-r border-[#29372D] h-full shadow-2xl flex flex-col justify-between p-5 z-10">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#29372D] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#174B35] border border-[#25A56A]/35 text-[#C5A66A] flex items-center justify-center">
                    <Sprout className="w-5 h-5" />
                  </div>
                  <span className="text-base font-semibold text-[#E8EEE8]">SoilSense AI</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-8 h-8 rounded-lg bg-[#17241C] border border-[#29372D] flex items-center justify-center text-[#E8EEE8]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="space-y-1">
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D8C82]">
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
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium border ${
                        active
                          ? "bg-[#174B35]/80 text-[#E8EEE8] border-[#25A56A]/30"
                          : "text-[#9BA99F] border-transparent hover:bg-[#17241C] hover:text-[#E8EEE8]"
                      }`}
                    >
                      {active && (
                        <span aria-hidden="true" className="w-1 h-4 rounded-full bg-[#C5A66A] shrink-0" />
                      )}
                      <Icon className={`w-4 h-4 ${active ? "text-[#C5A66A]" : "text-[#7D8C82]"}`} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                {isAdmin && (
                  <Link
                    href="/admin/users"
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13.5px] font-medium border ${
                      pathname.startsWith("/admin")
                        ? "bg-[#174B35]/80 text-[#E8EEE8] border-[#25A56A]/30"
                        : "text-[#9BA99F] border-transparent hover:bg-[#17241C] hover:text-[#E8EEE8]"
                    }`}
                  >
                    {pathname.startsWith("/admin") && (
                      <span aria-hidden="true" className="w-1 h-4 rounded-full bg-[#C5A66A] shrink-0" />
                    )}
                    <ShieldCheck className="w-4 h-4 text-[#C5A66A]" />
                    <span>{tx("Admin Console", { hi: "एडमिन कंसोल" })}</span>
                  </Link>
                )}
              </nav>
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#5B272A] bg-[#2D1416] text-xs font-semibold text-[#E58A8A]"
            >
              <LogOut className="w-4 h-4" />
              <span>{tx("Sign out", { hi: "साइन आउट" })}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
