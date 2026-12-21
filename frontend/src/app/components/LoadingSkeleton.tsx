"use client";

import React from "react";

export function LoadingSkeleton({ variant = "dashboard" }: { variant?: "dashboard" | "cards" | "gallery" | "form" }) {
  if (variant === "gallery") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5" aria-busy="true">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="ss-card overflow-hidden">
            <div className="aspect-[4/3] ss-skeleton" />
            <div className="p-4 space-y-2.5">
              <div className="h-4 w-2/3 rounded-md ss-skeleton" />
              <div className="h-3 w-1/2 rounded-md ss-skeleton" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "cards") {
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="ss-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <div className="h-4 w-40 rounded-md ss-skeleton" />
              <div className="h-3 w-64 rounded-md ss-skeleton" />
            </div>
            <div className="flex gap-2">
              <div className="h-8 w-20 rounded-xl ss-skeleton" />
              <div className="h-8 w-24 rounded-xl ss-skeleton" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "form") {
    return (
      <div className="ss-card p-6 space-y-5" aria-busy="true">
        <div className="h-6 w-56 rounded-md ss-skeleton" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-12 rounded-xl ss-skeleton" />
          <div className="h-12 rounded-xl ss-skeleton" />
        </div>
        <div className="h-28 rounded-xl ss-skeleton" />
      </div>
    );
  }

  return (
    <div className="space-y-6" aria-busy="true">
      <div className="h-44 rounded-2xl ss-skeleton" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="ss-card p-5 space-y-3">
            <div className="h-3.5 w-28 rounded ss-skeleton" />
            <div className="h-8 w-20 rounded ss-skeleton" />
            <div className="h-3 w-36 rounded ss-skeleton" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 h-72 rounded-xl ss-skeleton" />
        <div className="lg:col-span-7 h-72 rounded-xl ss-skeleton" />
      </div>
    </div>
  );
}

export default LoadingSkeleton;
