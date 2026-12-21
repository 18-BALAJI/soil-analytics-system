"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Camera, ClipboardList, FlaskConical, Home, UserRound } from "lucide-react";
import { useI18n } from "../lib/i18n";

export default function MobileBottomNav({ dark = true }: { dark?: boolean }) {
  void dark;
  const pathname = usePathname();
  const { tx } = useI18n();

  const items = [
    {
      href: "/dashboard",
      label: tx("Dashboard"),
      icon: Home,
    },
    {
      href: "/analysis",
      label: tx("Analysis"),
      icon: FlaskConical,
    },
    {
      href: "/records",
      label: tx("Records"),
      icon: ClipboardList,
    },
    {
      href: "/images",
      label: tx("Gallery"),
      icon: Camera,
    },
    {
      href: "/settings",
      label: tx("Settings"),
      icon: UserRound,
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#111B15]/95 backdrop-blur-md border-t border-[#29372D] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
        {items.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`ss-btn-tactile flex flex-col items-center justify-center gap-1 rounded-xl mx-0.5 my-1 text-[11px] font-semibold ${
                active
                  ? "text-[#E8EEE8] bg-[#174B35]/75 border border-[#25A56A]/35"
                  : "text-[#9BA99F] border border-transparent hover:text-[#E8EEE8]"
              }`}
            >
              <Icon className={`w-[18px] h-[18px] ${active ? "text-[#C5A66A]" : "text-[#7D8C82]"}`} />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
