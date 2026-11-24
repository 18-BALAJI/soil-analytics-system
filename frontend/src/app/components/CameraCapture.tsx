"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, RotateCcw, X } from "lucide-react";

export default function CameraCapture({
  onCapture,
  onClose,
}: {
  onCapture: (file: File) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [capturedUrl, setCapturedUrl] = useState("");
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setActive(false);
  };

  useEffect(() => stopStream, []);

  useEffect(() => {
    if (!active || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    const markReady = () => setReady(video.readyState >= 2);
    video.addEventListener("loadedmetadata", markReady);
    video.addEventListener("canplay", markReady);
    void video.play().catch(() => {
      setError("The live preview could not start. Please check camera permissions.");
    });
    return () => {
      video.removeEventListener("loadedmetadata", markReady);
      video.removeEventListener("canplay", markReady);
    };
  }, [active]);

  useEffect(() => {
    if (capturedUrl) return () => URL.revokeObjectURL(capturedUrl);
  }, [capturedUrl]);

  async function startCamera() {
    setError("");
    setReady(false);
    setLoading(true);
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError("Camera access requires HTTPS or localhost.");
      setLoading(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser does not support live camera access. Use file upload fallback.");
      setLoading(false);
      return;
    }

    stopStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "NotAllowedError") {
        setError("Camera permission was denied. Allow camera access or upload an image file.");
      } else if (cause instanceof DOMException && cause.name === "NotReadableError") {
        setError("The camera is already in use by another application.");
      } else {
        setError("Unable to initialize camera. Check browser permissions and try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (
      !video ||
      !canvas ||
      !active ||
      !ready ||
      video.readyState < 2 ||
      video.videoWidth < 1 ||
      video.videoHeight < 1
    ) {
      setError("The camera preview is not ready yet. Wait a moment and try again.");
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      setError("Unable to process the camera frame.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("The captured photograph was invalid. Please try again.");
          return;
        }
        setCapturedUrl(URL.createObjectURL(blob));
        stopStream();
        const file = new File(
          [blob],
          `soil-capture-${Date.now()}.jpg`,
          { type: "image/jpeg" },
        );
        setCapturedFile(file);
      },
      "image/jpeg",
      0.92,
    );
  }

  function useCapturedPhoto() {
    if (!capturedFile) {
      setError("No valid captured photograph is available.");
      return;
    }
    onCapture(capturedFile);
  }

  function retake() {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl("");
    setCapturedFile(null);
    setError("");
    void startCamera();
  }

  function closeCamera() {
    stopStream();
    onClose();
  }

  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4 text-white shadow-2xl">
      <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Camera size={18} className="text-emerald-400" />
          <span className="text-sm font-bold tracking-tight">Live Soil Camera</span>
        </div>
        <button
          type="button"
          onClick={closeCamera}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          aria-label="Close camera"
        >
          <X size={18} />
        </button>
      </div>

      {capturedUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={capturedUrl}
          alt="Captured soil photograph"
          className="aspect-[4/3] w-full rounded-xl object-contain bg-black border border-slate-800"
        />
      ) : active ? (
        <video
          ref={videoRef}
          muted
          playsInline
          className="aspect-[4/3] w-full rounded-xl bg-black object-contain border border-slate-800"
        />
      ) : (
        <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl bg-slate-800/80 px-6 text-center border border-slate-700">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400 mb-3">
            <Camera size={28} />
          </div>
          <p className="text-sm font-bold text-white">
            {loading ? "Starting camera stream..." : "Camera ready to initialize"}
          </p>
          <p className="mt-1.5 max-w-xs text-xs text-slate-400">
            For best accuracy, hold camera 10–15 cm directly above the soil sample in natural lighting.
          </p>
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />

      {error && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-rose-950/80 border border-rose-800 p-3 text-xs text-rose-200"
        >
          {error}
        </p>
      )}

      <div className="mt-3.5 flex flex-wrap gap-2">
        {!active && !capturedUrl && (
          <button
            type="button"
            onClick={startCamera}
            disabled={loading}
            className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-3 text-xs font-bold text-white hover:from-emerald-700 hover:to-teal-700 transition-all disabled:opacity-50"
          >
            {loading ? "Opening Camera..." : "Start Camera Feed"}
          </button>
        )}
        {active && (
          <button
            type="button"
            onClick={capturePhoto}
            disabled={!ready}
            className="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-3 text-xs font-bold text-white hover:from-emerald-700 hover:to-teal-700 transition-all disabled:opacity-50"
          >
            {ready ? "Snap Soil Photo" : "Stabilizing Lens..."}
          </button>
        )}
        {capturedUrl && (
          <>
            <button
              type="button"
              onClick={retake}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-xs font-semibold text-white hover:bg-slate-700"
            >
              <RotateCcw size={14} /> Retake
            </button>
            <button
              type="button"
              onClick={useCapturedPhoto}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white hover:bg-emerald-700 shadow-lg shadow-emerald-900/40"
            >
              <Check size={16} /> Attach to Assessment
            </button>
          </>
        )}
      </div>
    </div>
  );
}
