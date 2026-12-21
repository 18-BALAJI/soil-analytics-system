"use client";

import React from "react";
import { Check } from "lucide-react";

export interface StepItem {
  id: string;
  title: string;
  subtitle?: string;
}

export default function StepProgress({
  steps,
  currentStep,
  onStepClick,
}: {
  steps: StepItem[];
  currentStep: number;
  onStepClick?: (index: number) => void;
}) {
  return (
    <nav aria-label="Assessment steps" className="ss-card p-3 sm:p-4">
      <ol className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
        {steps.map((step, idx) => {
          const isDone = idx < currentStep;
          const isCurrent = idx === currentStep;
          const clickable = Boolean(onStepClick && idx <= currentStep);

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onStepClick?.(idx)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all flex items-center gap-3 ${
                  isCurrent
                    ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45 shadow-sm"
                    : isDone
                      ? "bg-[#17241C] text-[#E8EEE8] border-[#25A56A]/30 hover:bg-[#1E2E24]"
                      : "bg-[#0E1612] text-[#7D8C82] border-[#29372D]/70 cursor-default"
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                    isCurrent
                      ? "bg-[#C5A66A] text-[#090E0B]"
                      : isDone
                        ? "bg-[#25A56A] text-[#090E0B]"
                        : "bg-[#111B15] text-[#7D8C82] border border-[#29372D]"
                  }`}
                >
                  {isDone ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold truncate">{step.title}</span>
                  {step.subtitle && (
                    <span
                      className={`block text-[11px] truncate ${
                        isCurrent ? "text-[#C7D4C9]" : "text-[#9BA99F]"
                      }`}
                    >
                      {step.subtitle}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
