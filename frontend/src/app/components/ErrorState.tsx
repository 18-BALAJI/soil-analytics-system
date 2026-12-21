"use client";

import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useI18n } from "../lib/i18n";

export default function ErrorState({
  title,
  message,
  onRetry,
  retryLabel,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  const { tx } = useI18n();
  const resolvedTitle = title ?? tx("Unable to load data");
  const resolvedRetry = retryLabel ?? tx("Try again");
  return (
    <div
      role="alert"
      className="rounded-xl border border-[#5B272A] bg-[#2D1416] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#3A191C] border border-[#6E3034] text-[#E58A8A] flex items-center justify-center shrink-0">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[#F5D0D0]">{resolvedTitle}</p>
          <p className="text-xs sm:text-sm text-[#E5B0B0] mt-0.5 leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#111B15] border border-[#5B272A] text-[#F5D0D0] hover:bg-[#17241C] text-xs font-semibold shrink-0 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{resolvedRetry}</span>
        </button>
      )}
    </div>
  );
}
