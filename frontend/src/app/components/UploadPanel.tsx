"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, RefreshCw, Trash2, UploadCloud } from "lucide-react";

export default function UploadPanel({
  file,
  previewUrl,
  onSelectFile,
  onRemoveFile,
  title = "Upload photograph",
  subtitle = "JPEG or PNG up to 10 MB",
  replaceLabel = "Replace photo",
  removeLabel = "Remove",
  hint,
}: {
  file: File | null;
  previewUrl: string | null;
  onSelectFile: (file: File) => void;
  onRemoveFile: () => void;
  title?: string;
  subtitle?: string;
  replaceLabel?: string;
  removeLabel?: string;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const picked = files?.[0];
    if (!picked) return;
    onSelectFile(picked);
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="sr-only"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {!previewUrl ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-xl border border-dashed p-6 sm:p-8 text-center cursor-pointer transition-colors ${
            dragging
              ? "border-[#25A56A] bg-[#174B35]/35"
              : "border-[#29372D] bg-[#0D1410] hover:border-[#25A56A]/60 hover:bg-[#17241C]"
          }`}
        >
          <div className="w-12 h-12 rounded-xl bg-[#174B35]/70 border border-[#25A56A]/25 text-[#25A56A] flex items-center justify-center mx-auto mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-[#E8EEE8]">{title}</p>
          <p className="text-xs text-[#9BA99F] mt-1">{subtitle}</p>
          {hint && <p className="text-[11px] text-[#C5A66A] mt-2 font-medium">{hint}</p>}
        </div>
      ) : (
        <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-full sm:w-32 aspect-[4/3] rounded-lg overflow-hidden bg-[#090E0B] shrink-0 border border-[#29372D]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt={file?.name || "Uploaded preview"} className="w-full h-full object-cover" />
          </div>
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#E8EEE8]">
              <ImagePlus className="w-4 h-4 shrink-0 text-[#25A56A]" />
              <span className="truncate">{file?.name || "Selected image"}</span>
            </div>
            {file && (
              <p className="text-xs text-[#9BA99F] tabular-nums">
                {(file.size / (1024 * 1024)).toFixed(2)} MB · {file.type || "image"}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111B15] border border-[#29372D] hover:border-[#25A56A]/50 hover:bg-[#1A2920] text-xs font-semibold text-[#E8EEE8] transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#25A56A]" />
                <span>{replaceLabel}</span>
              </button>
              <button
                type="button"
                onClick={onRemoveFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2D1416] border border-[#5B272A] hover:bg-[#3A191C] text-xs font-semibold text-[#E58A8A] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{removeLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
