"use client";

import React from "react";

export default function PageHeader({
  eyebrow,
  title,
  subtitle,
  meta,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-3 border-b border-[#29372D]/70">
      <div className="space-y-1.5 min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C5A66A]">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#E8EEE8]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[#9BA99F] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
        {meta && <div className="pt-1 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  );
}
