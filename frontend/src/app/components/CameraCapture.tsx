"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, RefreshCw, X } from "lucide-react";

interface CameraCaptureProps {
  onCapture: (file: File) => void;
  onClose?: () => void;
}

export default function CameraCapture({ onCapture, onClose }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [status, setStatus] = useState<"initializing" | "active" | "error">("initializing");
  const [errorMessage, setErrorMessage] = useState("");
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const startCamera = async () => {
      stopCamera();
      setStatus("initializing");
      setErrorMessage("");

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage(
            "Camera API requires HTTPS or localhost. Use the rear camera button below or upload an image file.",
          );
        }
        return;
      }

      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = mediaStream;
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play();
        }
        setStatus("active");
      } catch (err: unknown) {
        if (cancelled) return;
        setStatus("error");
        const msg =
          err instanceof Error
            ? err.message
            : "Camera access denied or no camera detected on this device.";
        setErrorMessage(msg);
      }
    };

    const timer = window.setTimeout(() => {
      void startCamera();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stopCamera();
    };
  }, [facingMode]);

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 960;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setCapturedPreview(dataUrl);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `soil-capture-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopCamera();
        onCapture(file);
      },
      "image/jpeg",
      0.92,
    );
  };

  const handleRetake = () => {
    setCapturedPreview(null);
    setFacingMode((prev) => prev);
  };

  return (
    <div className="bg-[#090E0B] text-[#E8EEE8] rounded-xl overflow-hidden border border-[#29372D] shadow-lg">
      <div className="flex items-center justify-between px-4 py-3 bg-[#111B15] border-b border-[#29372D]">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="w-2 h-2 rounded-full bg-[#25A56A] animate-pulse" />
          <span>Live Soil Camera (Field Mode)</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFacingMode((m) => (m === "environment" ? "user" : "environment"))}
            className="p-1.5 rounded-lg bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] transition-colors"
            title="Switch Camera Lens"
          >
            <RefreshCw size={14} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="p-1.5 rounded-lg bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] transition-colors"
              title="Close Camera"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="relative aspect-[4/3] bg-black flex items-center justify-center">
        {capturedPreview ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={capturedPreview}
            alt="Captured Soil Frame"
            className="w-full h-full object-cover"
          />
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${status === "active" ? "opacity-100" : "opacity-0"}`}
          />
        )}

        {status === "initializing" && !capturedPreview && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-xs text-[#9BA99F] gap-2">
            <Camera size={28} className="animate-pulse text-[#25A56A]" />
            <span>Initializing device camera...</span>
          </div>
        )}

        {status === "error" && !capturedPreview && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-2 bg-[#090E0B]">
            <AlertCircle size={28} className="text-[#D99B38]" />
            <p className="text-xs font-semibold text-[#E8EEE8]">Camera Unavailable</p>
            <p className="text-[11px] text-[#9BA99F] max-w-xs">{errorMessage}</p>
          </div>
        )}

        {status === "active" && !capturedPreview && (
          <div className="absolute inset-6 border border-[#C5A66A]/45 rounded-xl pointer-events-none flex items-end justify-center pb-2">
            <span className="bg-[#090E0B]/80 border border-[#29372D] text-[10px] px-2.5 py-0.5 rounded-full text-[#C5A66A] font-medium">
              Center top-soil sample in natural lighting
            </span>
          </div>
        )}
      </div>

      <canvas ref={canvasRef} className="hidden" />

      <div className="p-3 bg-[#111B15] border-t border-[#29372D] flex items-center justify-center gap-3">
        {capturedPreview ? (
          <button
            type="button"
            onClick={handleRetake}
            className="px-4 py-2 rounded-lg bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] text-xs font-semibold transition-colors"
          >
            Retake Frame
          </button>
        ) : (
          <button
            type="button"
            disabled={status !== "active"}
            onClick={handleCapture}
            className="px-5 py-2.5 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 disabled:bg-[#17241C] disabled:text-[#7D8C82] text-xs font-semibold text-[#E8EEE8] flex items-center gap-2 transition-colors"
          >
            <Camera size={15} className="text-[#25A56A]" />
            Capture Soil Photo
          </button>
        )}
      </div>
    </div>
  );
}
