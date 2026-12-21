"use client";

import React from "react";
import { Info } from "lucide-react";
import { useI18n } from "../lib/i18n";
import StatusBadge, { toneFromStatus } from "./StatusBadge";

export interface NutrientIndicatorProps {
  label: string;
  symbol?: string;
  value: number;
  unit: string;
  idealRangeLabel: string;
  idealMin: number;
  idealMax: number;
  maxScale: number;
  status?: string;
  advice?: string;
  tooltip?: string;
  compact?: boolean;
}

export default function NutrientIndicator({
  label,
  symbol,
  value,
  unit,
  idealRangeLabel,
  idealMin,
  idealMax,
  maxScale,
  status,
  advice,
  tooltip,
  compact = false,
}: NutrientIndicatorProps) {
  const { tx, translateTerm } = useI18n();
  const safeVal = Number.isFinite(value) ? value : 0;
  const pct = Math.max(2, Math.min(100, (safeVal / maxScale) * 100));
  const idealStartPct = Math.max(0, Math.min(100, (idealMin / maxScale) * 100));
  const idealWidthPct = Math.max(
    4,
    Math.min(100 - idealStartPct, ((idealMax - idealMin) / maxScale) * 100),
  );

  const inIdeal = safeVal >= idealMin && safeVal <= idealMax;
  const barColor = inIdeal
    ? "bg-[#25A56A]"
    : safeVal < idealMin
      ? safeVal < idealMin * 0.6
        ? "bg-[#D96B6B]"
        : "bg-[#D99B38]"
      : "bg-orange-400";

  return (
    <div
      className={`rounded-xl border border-[#29372D] bg-[#17241C] ${
        compact ? "p-3.5" : "p-4"
      } space-y-2.5`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {symbol && (
            <span className="w-7 h-7 rounded-md bg-[#111B15] border border-[#29372D] text-[#C5A66A] text-xs font-semibold flex items-center justify-center shrink-0">
              {symbol}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-medium text-[#E8EEE8] leading-snug">{label}</span>
              {tooltip && (
                <span
                  title={tooltip}
                  aria-label={tooltip}
                  className="text-[#9BA99F] hover:text-[#E8EEE8] cursor-help shrink-0"
                >
                  <Info className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
            <p className="text-xs text-[#9BA99F]">
              {tx("Target:")} {idealRangeLabel}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0 flex flex-col items-end gap-1">
          <div className="text-base font-semibold text-[#E8EEE8] tabular-nums">
            {Number.isInteger(safeVal) ? safeVal : safeVal.toFixed(1)}
            <span className="text-xs font-normal text-[#9BA99F] ml-1">{unit}</span>
          </div>
          {status && (
            <StatusBadge
              label={translateTerm(status)}
              tone={toneFromStatus(status)}
            />
          )}
        </div>
      </div>

      {/* Linear range track with highlighted agronomic optimal window */}
      <div className="relative h-2 rounded-full bg-[#090E0B] border border-[#29372D]/70 overflow-hidden">
        <div
          className="absolute inset-y-0 bg-[#25A56A]/20 border-x border-[#25A56A]/45"
          style={{ left: `${idealStartPct}%`, width: `${idealWidthPct}%` }}
          title={`${tx("Optimal window:")} ${idealRangeLabel}`}
        />
        <div
          className={`relative h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {advice && !compact && (
        <p className="text-xs text-[#9BA99F] leading-relaxed">{advice}</p>
      )}
    </div>
  );
}
