"use client";

import React from "react";
import { Info } from "lucide-react";

export default function ChartCard({
  title,
  subtitle,
  scopeTag,
  tooltip,
  action,
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  scopeTag?: string;
  tooltip?: string;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="ss-card p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-semibold text-[#E8EEE8] tracking-tight">
              {title}
            </h2>
            {scopeTag && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-[#17241C] text-[#C5A66A] border border-[#29372D]">
                {scopeTag}
              </span>
            )}
            {tooltip && (
              <span
                title={tooltip}
                aria-label={tooltip}
                className="text-[#9BA99F] hover:text-[#E8EEE8] cursor-help"
              >
                <Info className="w-4 h-4" />
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#9BA99F] leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>

      <div className="w-full min-h-[260px]">{children}</div>

      {footer && (
        <div className="pt-3 border-t border-[#29372D] text-xs text-[#9BA99F]">
          {footer}
        </div>
      )}
    </section>
  );
}
