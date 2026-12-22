"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "../lib/i18n";
import { useTheme } from "../lib/theme";

export default function ThemeToggle({
  variant = "compact",
}: {
  variant?: "compact" | "cards";
}) {
  const { theme, setTheme } = useTheme();
  const { tx } = useI18n();

  if (variant === "cards") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label={tx("Appearance")}>
        <button
          type="button"
          role="radio"
          aria-checked={theme === "light"}
          onClick={() => setTheme("light")}
          className={`ss-btn-tactile flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
            theme === "light"
              ? "border-[#174B35] bg-[#E7F6ED] text-[#132119] ring-2 ring-[#25A56A]/30"
              : "border-[#29372D] bg-[#17241C] text-[#E8EEE8] hover:border-[#36493B]"
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
              theme === "light"
                ? "bg-[#174B35] border-[#25A56A]/40 text-amber-300"
                : "bg-[#111B15] border-[#29372D] text-[#C5A66A]"
            }`}
          >
            <Sun className="w-4 h-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{tx("Light Mode")}</span>
            <span className="block text-xs opacity-80 mt-0.5 leading-relaxed">
              {tx("Bright outdoor-friendly display")}
            </span>
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={theme === "dark"}
          onClick={() => setTheme("dark")}
          className={`ss-btn-tactile flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
            theme === "dark"
              ? "border-[#25A56A]/50 bg-[#174B35]/35 text-[#E8EEE8] ring-2 ring-[#25A56A]/25"
              : "border-[#D5E0D8] bg-[#F4F7F4] text-[#132119] hover:border-[#9BB5A5]"
          }`}
        >
          <span
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
              theme === "dark"
                ? "bg-[#174B35] border-[#25A56A]/40 text-[#C5A66A]"
                : "bg-white border-[#D5E0D8] text-[#174B35]"
            }`}
          >
            <Moon className="w-4 h-4" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{tx("Dark Mode")}</span>
            <span className="block text-xs opacity-80 mt-0.5 leading-relaxed">
              {tx("Low-glare Midnight Earth display")}
            </span>
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="inline-flex items-center rounded-lg border border-[#29372D] bg-[#111B15] p-0.5 shrink-0"
      role="group"
      aria-label={tx("Appearance")}
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-pressed={theme === "light"}
        title={tx("Switch to Light Mode")}
        aria-label={tx("Switch to Light Mode")}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
          theme === "light"
            ? "bg-[#174B35] text-white shadow-xs"
            : "text-[#9BA99F] hover:text-[#E8EEE8]"
        }`}
      >
        <Sun className="w-3.5 h-3.5" />
        <span className="hidden md:inline">{tx("Light")}</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-pressed={theme === "dark"}
        title={tx("Switch to Dark Mode")}
        aria-label={tx("Switch to Dark Mode")}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
          theme === "dark"
            ? "bg-[#174B35] text-[#E8EEE8] shadow-xs"
            : "text-[#52665B] hover:text-[#132119]"
        }`}
      >
        <Moon className="w-3.5 h-3.5" />
        <span className="hidden md:inline">{tx("Dark")}</span>
      </button>
    </div>
  );
}
