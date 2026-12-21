"use client";

import React, { useRef } from "react";
import { Camera, Smartphone } from "lucide-react";
import CameraCapture from "./CameraCapture";

export default function CameraPanel({
  onCapture,
  onClose,
  title = "Live Field Camera",
  subtitle = "Hold steady in natural daylight for clearer particle-size and leaf symptom visibility.",
}: {
  onCapture: (file: File) => void;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}) {
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#174B35]/70 border border-[#25A56A]/25 text-[#25A56A] flex items-center justify-center shrink-0">
          <Camera className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-[#E8EEE8]">{title}</p>
          <p className="text-xs text-[#9BA99F] mt-0.5">{subtitle}</p>
        </div>
      </div>

      <CameraCapture onCapture={onCapture} onClose={onClose} />

      <div className="pt-1 flex justify-center">
        <input
          ref={nativeCameraRef}
          type="file"
          accept="image/jpeg,image/png"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onCapture(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => nativeCameraRef.current?.click()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C5A66A] hover:text-[#DFC289] hover:underline"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Or open native mobile rear camera</span>
        </button>
      </div>
    </div>
  );
}
