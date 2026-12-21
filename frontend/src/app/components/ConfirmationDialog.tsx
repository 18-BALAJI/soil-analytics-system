"use client";

import React from "react";
import { AlertTriangle, X } from "lucide-react";
import { useI18n } from "../lib/i18n";

export interface ConfirmationDialogProps {
  open: boolean;
  title: string;
  description?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmationDialog({
  open,
  title,
  description,
  message,
  confirmLabel,
  cancelLabel,
  destructive = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  const { tx } = useI18n();
  if (!open) return null;
  const resolvedConfirm = confirmLabel ?? tx("Confirm");
  const resolvedCancel = cancelLabel ?? tx("Cancel");
  const copy = description ?? message ?? "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050806]/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ss-confirm-title"
    >
      <div className="ss-card max-w-md w-full p-6 relative ss-fade-up border-[#36493B]">
        <button
          type="button"
          onClick={onCancel}
          aria-label={resolvedCancel}
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-[#9BA99F] hover:text-[#E8EEE8] hover:bg-[#17241C] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 pr-6">
          <div
            className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
              destructive
                ? "bg-[#2D1416] border-[#5B272A] text-[#E58A8A]"
                : "bg-[#174B35]/70 border-[#25A56A]/30 text-[#25A56A]"
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 id="ss-confirm-title" className="text-base font-semibold text-[#E8EEE8]">
              {title}
            </h3>
            {copy && (
              <p className="text-sm text-[#9BA99F] mt-1.5 leading-relaxed">
                {copy}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-4 py-2 rounded-lg border border-[#29372D] bg-[#17241C] hover:bg-[#1E2E24] text-sm font-semibold text-[#E8EEE8] transition-colors disabled:opacity-60"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-60 ${
              destructive
                ? "bg-[#B84347] hover:bg-[#CC5155] text-white"
                : "bg-[#174B35] hover:bg-[#1E6044] text-[#E8EEE8] border border-[#25A56A]/35"
            }`}
          >
            {busy ? tx("Working...") : resolvedConfirm}
          </button>
        </div>
      </div>
    </div>
  );
}
