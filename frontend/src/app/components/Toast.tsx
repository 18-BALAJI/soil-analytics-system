"use client";

import React, { useEffect } from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "info" | "error";

export default function Toast({
  message,
  tone = "info",
  onClose,
  durationMs = 4200,
}: {
  message: string | null;
  tone?: ToastTone;
  onClose: () => void;
  durationMs?: number;
}) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, durationMs);
    return () => clearTimeout(timer);
  }, [message, durationMs, onClose]);

  if (!message) return null;

  const palette =
    tone === "success"
      ? "bg-[#112A1F] text-[#E8EEE8] border-[#25A56A]/45"
      : tone === "error"
        ? "bg-[#2D1416] text-[#F5D0D0] border-[#6E3034]"
        : "bg-[#111B15] text-[#E8EEE8] border-[#29372D]";

  const Icon =
    tone === "success" ? CheckCircle2 : tone === "error" ? AlertCircle : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm ss-fade-up"
    >
      <div className={`rounded-xl border px-4 py-3 shadow-2xl flex items-center gap-3 ${palette}`}>
        <Icon
          className={`w-4 h-4 shrink-0 ${
            tone === "success"
              ? "text-[#25A56A]"
              : tone === "error"
                ? "text-[#E58A8A]"
                : "text-[#C5A66A]"
          }`}
        />
        <p className="text-xs sm:text-sm font-medium leading-snug flex-1">{message}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="p-1 rounded-md hover:bg-white/10 transition-colors shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
