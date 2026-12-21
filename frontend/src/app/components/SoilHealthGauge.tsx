"use client";

import React from "react";
import { useI18n } from "../lib/i18n";
import StatusBadge, { toneFromStatus } from "./StatusBadge";

export interface SoilHealthGaugeProps {
  score: number;
  rating: string;
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  methodologyNote?: string;
  variant?: "default" | "gold";
}

export default function SoilHealthGauge({
  score,
  rating,
  size = "md",
  subtitle,
  methodologyNote,
  variant = "default",
}: SoilHealthGaugeProps) {
  const { tx, txf, translateTerm } = useI18n();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  const translatedRating = translateTerm(rating);
  const dims = size === "lg" ? 184 : size === "sm" ? 124 : 156;
  const strokeWidth = size === "lg" ? 11 : size === "sm" ? 8 : 10;
  const radius = (dims - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const ringColor =
    clamped >= 75
      ? variant === "gold"
        ? "#C5A66A"
        : "#25A56A"
      : clamped >= 50
        ? "#D99B38"
        : "#D96B6B";

  return (
    <div className="flex flex-col items-center text-center gap-3">
      <div
        className="relative inline-flex items-center justify-center"
        style={{ width: dims, height: dims }}
      >
        <svg
          width={dims}
          height={dims}
          viewBox={`0 0 ${dims} ${dims}`}
          className="-rotate-90"
          role="img"
          aria-label={txf("Soil Health Score {score} out of 100 ({rating})", {
            score: Math.round(clamped),
            rating: translatedRating,
          })}
        >
          <circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            fill="none"
            stroke="#29372D"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-3">
          <span
            className={`font-semibold tracking-tight tabular-nums leading-none text-[#E8EEE8] ${
              size === "lg" ? "text-4xl" : size === "sm" ? "text-2xl" : "text-3xl"
            }`}
          >
            {Math.round(clamped)}
          </span>
          <span className="text-[11px] font-medium mt-1.5 text-[#9BA99F] tabular-nums">
            {tx("/ 100 SHI")}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <StatusBadge label={translatedRating} tone={toneFromStatus(rating)} />
        {subtitle && (
          <p className="text-xs leading-relaxed max-w-xs mx-auto text-[#9BA99F]">
            {subtitle}
          </p>
        )}
        {methodologyNote && (
          <p className="text-[11px] leading-snug text-[#9BA99F]/85">
            {methodologyNote}
          </p>
        )}
      </div>
    </div>
  );
}
