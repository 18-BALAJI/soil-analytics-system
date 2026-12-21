"use client";

import React from "react";
import { useTheme } from "../lib/theme";

export type BadgeTone =
  | "optimal"
  | "sufficient"
  | "warning"
  | "deficient"
  | "excessive"
  | "ml"
  | "rule"
  | "gold"
  | "neutral";

const TONE_MAP_DARK: Record<BadgeTone, string> = {
  optimal: "bg-[#174B35]/65 text-emerald-300 border-[#25A56A]/40",
  sufficient: "bg-[#174B35]/65 text-emerald-300 border-[#25A56A]/40",
  warning: "bg-amber-950/60 text-amber-300 border-amber-600/40",
  deficient: "bg-rose-950/60 text-rose-300 border-rose-700/45",
  excessive: "bg-orange-950/60 text-orange-300 border-orange-700/45",
  ml: "bg-[#C5A66A]/15 text-[#E3C992] border-[#C5A66A]/35",
  gold: "bg-[#C5A66A]/15 text-[#E3C992] border-[#C5A66A]/35",
  rule: "bg-[#17241C] text-[#E8EEE8] border-[#29372D]",
  neutral: "bg-[#17241C] text-[#9BA99F] border-[#29372D]",
};

const TONE_MAP_LIGHT: Record<BadgeTone, string> = {
  optimal: "bg-emerald-50 text-emerald-800 border-emerald-300",
  sufficient: "bg-emerald-50 text-emerald-800 border-emerald-300",
  warning: "bg-amber-50 text-amber-800 border-amber-300",
  deficient: "bg-rose-50 text-rose-800 border-rose-300",
  excessive: "bg-orange-50 text-orange-800 border-orange-300",
  ml: "bg-amber-50/90 text-[#8D651C] border-[#D8BE86]",
  gold: "bg-amber-50/90 text-[#8D651C] border-[#D8BE86]",
  rule: "bg-[#EDF3EF] text-[#132119] border-[#D5E0D8]",
  neutral: "bg-[#F4F7F4] text-[#52665B] border-[#D5E0D8]",
};

export function toneFromStatus(status?: string | null): BadgeTone {
  const s = (status || "").toLowerCase();
  if (!s) return "neutral";
  if (
    s.includes("optimal") ||
    s.includes("excellent") ||
    s.includes("healthy") ||
    s.includes("high fertility") ||
    s.includes("sufficient") ||
    s.includes("highly recommended")
  ) {
    return "optimal";
  }
  if (
    s.includes("moderate") ||
    s.includes("fair") ||
    s.includes("medium") ||
    s.includes("acidic") ||
    s.includes("alkaline") ||
    s.includes("amendments")
  ) {
    return "warning";
  }
  if (s.includes("excess") || s.includes("high")) {
    return "excessive";
  }
  if (
    s.includes("low") ||
    s.includes("deficient") ||
    s.includes("poor") ||
    s.includes("dry") ||
    s.includes("severe") ||
    s.includes("needs") ||
    s.includes("not recommended")
  ) {
    return "deficient";
  }
  return "neutral";
}

export default function StatusBadge({
  label,
  tone = "neutral",
  icon,
  className = "",
}: {
  label: string;
  tone?: BadgeTone;
  icon?: React.ReactNode;
  className?: string;
}) {
  const { theme } = useTheme();
  const palette = theme === "light" ? TONE_MAP_LIGHT[tone] : TONE_MAP_DARK[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${palette} ${className}`}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}
