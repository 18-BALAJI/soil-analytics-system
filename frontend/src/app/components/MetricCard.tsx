"use client";

import React from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import StatusBadge, { BadgeTone } from "./StatusBadge";

export interface MetricCardProps {
  label: string;
  value: string | number;
  unit?: string;
  scopeTag?: string;
  subtext?: string;
  badgeLabel?: string;
  badgeTone?: BadgeTone;
  tooltip?: string;
  icon?: React.ReactNode;
  href?: string;
  accent?: "default" | "forest" | "gold";
  compactValue?: boolean;
}

export default function MetricCard({
  label,
  value,
  unit,
  scopeTag,
  subtext,
  badgeLabel,
  badgeTone = "neutral",
  tooltip,
  icon,
  href,
  accent = "default",
  compactValue = false,
}: MetricCardProps) {
  const isForest = accent === "forest";
  const isGold = accent === "gold";

  const surfaceClass = isForest
    ? "bg-[#174B35]/35 border border-[#25A56A]/30 rounded-2xl"
    : isGold
      ? "bg-[#17241C] border border-[#C5A66A]/30 rounded-2xl"
      : "ss-card";

  const strValue = String(value);
  const autoCompact = compactValue || strValue.length > 10;

  const content = (
    <div
      className={`${surfaceClass} ${href ? "ss-card-interactive" : ""} p-5 flex flex-col justify-between h-full gap-3.5`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#9BA99F] truncate">
              {label}
            </p>
            {tooltip && (
              <span
                title={tooltip}
                aria-label={tooltip}
                className="inline-flex cursor-help shrink-0 text-[#9BA99F] hover:text-[#E8EEE8]"
              >
                <Info className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
          {scopeTag && (
            <span className="inline-block mt-1.5 text-[11px] font-medium px-2 py-0.5 rounded bg-[#17241C] text-[#9BA99F] border border-[#29372D] truncate max-w-full">
              {scopeTag}
            </span>
          )}
        </div>
        {icon && (
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
              isGold
                ? "bg-[#C5A66A]/12 text-[#C5A66A] border-[#C5A66A]/30"
                : "bg-[#17241C] text-[#25A56A] border-[#29372D]"
            }`}
          >
            {icon}
          </div>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2 min-w-0">
        <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
          <span
            title={autoCompact ? strValue : undefined}
            className={`font-semibold tracking-tight tabular-nums truncate block text-[#E8EEE8] ${
              autoCompact ? "text-lg sm:text-xl font-mono" : "text-2xl sm:text-3xl"
            }`}
          >
            {value}
          </span>
          {unit && (
            <span className="text-xs font-medium text-[#9BA99F] shrink-0">
              {unit}
            </span>
          )}
        </div>
        {badgeLabel && (
          <div className="shrink-0">
            <StatusBadge label={badgeLabel} tone={badgeTone} />
          </div>
        )}
      </div>

      {subtext && (
        <p className="text-xs text-[#9BA99F] leading-relaxed truncate">
          {subtext}
        </p>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus:outline-none">
        {content}
      </Link>
    );
  }
  return content;
}
