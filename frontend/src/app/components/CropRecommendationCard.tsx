"use client";

import React from "react";
import { Leaf, Sprout } from "lucide-react";
import { CropRecommendation } from "../lib/api";
import { useI18n } from "../lib/i18n";
import StatusBadge, { toneFromStatus } from "./StatusBadge";

export default function CropRecommendationCard({
  crop,
  compact = false,
}: {
  crop: CropRecommendation;
  compact?: boolean;
}) {
  const { tx, translateTerm } = useI18n();

  return (
    <article className="rounded-xl border border-[#29372D] bg-[#17241C] hover:border-[#36493B] hover:bg-[#1B2B22] transition-colors p-4 sm:p-5 flex flex-col justify-between gap-3.5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#174B35]/70 border border-[#25A56A]/25 text-[#25A56A] flex items-center justify-center shrink-0">
              <Sprout className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-[#E8EEE8] truncate">
                {translateTerm(crop.name)}
              </h4>
              <p className="text-[11px] text-[#9BA99F] truncate mt-0.5">
                {translateTerm(crop.category)} · {translateTerm(crop.season)}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#111B15] border border-[#C5A66A]/35 text-[#C5A66A] text-xs font-semibold tabular-nums shrink-0">
            {Math.round(crop.suitability_score)}% {tx("match")}
          </span>
        </div>

        <StatusBadge
          label={translateTerm(crop.recommendation_category)}
          tone={toneFromStatus(crop.recommendation_category)}
        />

        <p className={`text-xs text-[#C7D4C9] leading-relaxed ${compact ? "line-clamp-3" : ""}`}>
          {crop.match_explanation || crop.description}
        </p>
      </div>

      {!compact && (
        <div className="pt-3 border-t border-[#29372D] text-[11px] text-[#9BA99F] space-y-1.5">
          <p className="flex items-start gap-1.5">
            <Leaf className="w-3.5 h-3.5 text-[#25A56A] shrink-0 mt-0.5" />
            <span>
              <strong className="text-[#E8EEE8] font-medium">{tx("Care Plan:")}</strong>{" "}
              {crop.fertilizer_plan}
            </span>
          </p>
          {crop.limiting_factors && crop.limiting_factors.length > 0 && (
            <p className="text-[#E8BA67]">
              <strong className="font-medium">{tx("Watch:")}</strong>{" "}
              {crop.limiting_factors.map((f) => translateTerm(f)).join(", ")}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
