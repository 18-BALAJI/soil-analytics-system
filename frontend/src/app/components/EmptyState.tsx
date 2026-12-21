"use client";

import React from "react";
import Link from "next/link";

export default function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionHref,
  onAction,
  secondaryLabel,
  secondaryHref,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  secondaryHref?: string;
}) {
  return (
    <div className="ss-card px-6 py-12 sm:py-16 text-center max-w-2xl mx-auto">
      <div className="w-14 h-14 rounded-xl bg-[#174B35]/70 border border-[#25A56A]/25 text-[#25A56A] flex items-center justify-center mx-auto mb-5">
        {icon}
      </div>
      <h3 className="text-lg sm:text-xl font-semibold text-[#E8EEE8] tracking-tight">
        {title}
      </h3>
      <p className="text-sm text-[#9BA99F] mt-2 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {(actionLabel || secondaryLabel) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && actionHref && (
            <Link
              href={actionHref}
              className="ss-btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/35 text-[#E8EEE8] text-sm font-semibold"
            >
              {actionLabel}
            </Link>
          )}
          {actionLabel && onAction && !actionHref && (
            <button
              type="button"
              onClick={onAction}
              className="ss-btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/35 text-[#E8EEE8] text-sm font-semibold"
            >
              {actionLabel}
            </button>
          )}
          {secondaryLabel && secondaryHref && (
            <Link
              href={secondaryHref}
              className="ss-btn-tactile inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#17241C] hover:bg-[#1E2D24] border border-[#29372D] text-[#E8EEE8] text-sm font-semibold"
            >
              {secondaryLabel}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
