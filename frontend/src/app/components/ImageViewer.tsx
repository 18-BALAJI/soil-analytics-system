"use client";

import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Columns2, Expand, Eye, Info, Square, X } from "lucide-react";
import { useI18n } from "../lib/i18n";
import StatusBadge from "./StatusBadge";

export interface ImageStageItem {
  id: string;
  label: string;
  src: string | null;
  shows: string;
  doesNotProve: string;
  badge?: string;
}

export default function ImageViewer({
  stages,
  title,
  subtitle,
  allowLightbox = true,
  onPrevItem,
  onNextItem,
  hasPrevItem,
  hasNextItem,
}: {
  stages: ImageStageItem[];
  title?: string;
  subtitle?: string;
  allowLightbox?: boolean;
  onPrevItem?: () => void;
  onNextItem?: () => void;
  hasPrevItem?: boolean;
  hasNextItem?: boolean;
}) {
  const { tx, txf } = useI18n();
  const availableStages = stages.filter((s) => Boolean(s.src));
  const [activeId, setActiveId] = useState<string>(() => availableStages[0]?.id ?? stages[0]?.id ?? "original");
  const [compareMode, setCompareMode] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const originalStage = availableStages.find((s) => s.id === "original") ?? availableStages[0] ?? null;
  const activeStage = availableStages.find((s) => s.id === activeId) ?? availableStages[0];

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      if (e.key === "ArrowLeft" && hasPrevItem) onPrevItem?.();
      if (e.key === "ArrowRight" && hasNextItem) onNextItem?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, hasPrevItem, hasNextItem, onPrevItem, onNextItem]);

  if (!availableStages.length || !activeStage) return null;

  const canCompareWithOriginal = Boolean(
    originalStage && activeStage.id !== originalStage.id && originalStage.src,
  );

  return (
    <div className="space-y-4">
      {(title || subtitle || availableStages.length > 1) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {title && <h3 className="text-base font-semibold text-[#E8EEE8]">{title}</h3>}
            {subtitle && <p className="text-xs text-[#9BA99F] mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            {canCompareWithOriginal && (
              <button
                type="button"
                onClick={() => setCompareMode((v) => !v)}
                className={`ss-btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                  compareMode
                    ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/50"
                    : "bg-[#17241C] text-[#E8EEE8] border-[#29372D] hover:border-[#25A56A]/45"
                }`}
              >
                {compareMode ? <Square className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5 text-[#C5A66A]" />}
                <span>{compareMode ? tx("Single View") : tx("Compare with Original")}</span>
              </button>
            )}
            <StatusBadge
              label={txf("{count} views", { count: availableStages.length })}
              tone="optimal"
              icon={<Eye className="w-3 h-3" />}
            />
          </div>
        </div>
      )}

      {/* Stage Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Visual inspection views">
        {availableStages.map((stage, idx) => {
          const selected = stage.id === activeStage.id;
          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveId(stage.id)}
              className={`ss-btn-tactile inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                selected
                  ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/50"
                  : "bg-[#17241C] text-[#C7D4C9] border-[#29372D] hover:border-[#36493B]"
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                  selected ? "bg-[#C5A66A] text-[#090E0B]" : "bg-[#090E0B] text-[#9BA99F]"
                }`}
              >
                {idx + 1}
              </span>
              <span>{stage.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Viewer Canvas (Single or Side-by-Side Comparison) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7">
          {compareMode && canCompareWithOriginal && originalStage?.src ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 h-full">
              <div className="relative rounded-xl overflow-hidden border border-[#29372D] bg-[#090E0B] aspect-[4/3]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={originalStage.src}
                  alt={originalStage.label}
                  className="w-full h-full object-contain bg-[#090E0B]"
                />
                <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md bg-[#111B15]/90 border border-[#29372D] text-[#E8EEE8] text-[11px] font-semibold">
                  {originalStage.label}
                </span>
              </div>
              <div className="relative rounded-xl overflow-hidden border border-[#29372D] bg-[#090E0B] aspect-[4/3]">
                {activeStage.src && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={activeStage.src}
                    alt={activeStage.label}
                    className="w-full h-full object-contain bg-[#090E0B]"
                  />
                )}
                <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-md bg-[#174B35]/95 border border-[#25A56A]/35 text-[#E8EEE8] text-[11px] font-semibold">
                  {activeStage.label}
                </span>
                {allowLightbox && (
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    aria-label={tx("Expand")}
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111B15]/90 hover:bg-[#174B35] border border-[#29372D] text-[#E8EEE8] text-[11px] font-semibold"
                  >
                    <Expand className="w-3 h-3" />
                    <span>{tx("Expand")}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative rounded-xl overflow-hidden border border-[#29372D] bg-[#090E0B] aspect-[4/3]">
              {activeStage.src && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={activeStage.src}
                  alt={`${activeStage.label} view`}
                  className="w-full h-full object-contain bg-[#090E0B]"
                />
              )}
              {allowLightbox && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label={tx("Expand")}
                  className="ss-btn-tactile absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111B15]/90 hover:bg-[#174B35] border border-[#29372D] text-[#E8EEE8] text-xs font-semibold backdrop-blur-xs"
                >
                  <Expand className="w-3.5 h-3.5" />
                  <span>{tx("Expand")}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Plain-Language Scope & Explanations */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-xl border border-[#29372D] bg-[#17241C] p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#E8EEE8]">{activeStage.label}</span>
              {activeStage.badge && <StatusBadge label={activeStage.badge} tone="ml" />}
            </div>

            <div className="space-y-2 text-xs leading-relaxed">
              <div className="rounded-lg bg-[#123325]/70 border border-[#25A56A]/25 p-3">
                <p className="font-semibold text-[#6BD49E] mb-0.5">{tx("What this view shows")}</p>
                <p className="text-[#E8EEE8]">{activeStage.shows}</p>
              </div>
              <div className="rounded-lg bg-[#111B15] border border-[#29372D] p-3 flex items-start gap-2">
                <Info className="w-4 h-4 text-[#C5A66A] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[#E8EEE8] mb-0.5">{tx("Important limit")}</p>
                  <p className="text-[#9BA99F]">{activeStage.doesNotProve}</p>
                </div>
              </div>
            </div>
          </div>

          {availableStages.length > 1 && (
            <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-[#29372D]">
              {availableStages.map((stage) => (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveId(stage.id)}
                  title={stage.label}
                  className={`aspect-square rounded-lg overflow-hidden border transition-all bg-[#090E0B] ${
                    stage.id === activeStage.id
                      ? "border-[#C5A66A] ring-2 ring-[#C5A66A]/30"
                      : "border-[#29372D] opacity-70 hover:opacity-100"
                  }`}
                >
                  {stage.src && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={stage.src} alt={stage.label} className="w-full h-full object-cover" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full-Screen Lightbox */}
      {lightboxOpen && activeStage.src && (
        <div
          className="fixed inset-0 z-50 bg-[#050806]/95 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen soil image inspection"
        >
          <div className="flex items-center justify-between text-[#E8EEE8] gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{activeStage.label}</p>
              <p className="text-xs text-[#9BA99F] truncate">{activeStage.shows}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasPrevItem && (
                <button
                  type="button"
                  onClick={onPrevItem}
                  aria-label="Previous image"
                  className="w-9 h-9 rounded-lg bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] flex items-center justify-center"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {hasNextItem && (
                <button
                  type="button"
                  onClick={onNextItem}
                  aria-label="Next image"
                  className="w-9 h-9 rounded-lg bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] flex items-center justify-center"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close full-screen viewer"
                className="w-9 h-9 rounded-lg bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center my-4 min-h-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeStage.src}
              alt={activeStage.label}
              className="max-h-full max-w-full rounded-xl object-contain border border-[#29372D]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {availableStages.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveId(s.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  s.id === activeStage.id
                    ? "bg-[#174B35] text-[#C5A66A] border-[#C5A66A]/45"
                    : "bg-[#111B15] text-[#E8EEE8] border-[#29372D] hover:bg-[#17241C]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
