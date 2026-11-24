"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, X } from "lucide-react";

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
      setError("The live preview could not start. Check camera permissions.");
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
    if (!window.isSecureContext) {
      setError("Camera access requires HTTPS or localhost.");
      setLoading(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser does not support live camera access. Use the mobile camera fallback.");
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
        setError("Camera permission was denied. Allow camera access or use the mobile fallback.");
      } else if (cause instanceof DOMException && cause.name === "NotReadableError") {
        setError("The camera is already in use or unavailable.");
      } else {
        setError("Unable to start the camera. Check browser permissions and try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !active || !ready || video.readyState < 2 ||
        video.videoWidth < 1 || video.videoHeight < 1) {
      setError("The camera preview is not ready. Wait a moment and try again.");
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
    canvas.toBlob((blob) => {
      if (!blob) {
        setError("The captured photograph was invalid. Please try again.");
        return;
      }
      setCapturedUrl(URL.createObjectURL(blob));
      stopStream();
      const file = new File([blob], `soil-capture-${Date.now()}.jpg`, { type: "image/jpeg" });
      canvas.dataset.fileReady = "true";
      (canvas as HTMLCanvasElement & { capturedFile?: File }).capturedFile = file;
    }, "image/jpeg", 0.92);
  }

  function useCapturedPhoto() {
    const file = (canvasRef.current as (HTMLCanvasElement & { capturedFile?: File }) | null)?.capturedFile;
    if (!file) {
      setError("No valid captured photograph is available.");
      return;
    }
    onCapture(file);
  }

  function retake() {
    if (capturedUrl) URL.revokeObjectURL(capturedUrl);
    setCapturedUrl("");
    setError("");
    void startCamera();
  }

  function closeCamera() {
    stopStream();
    onClose();
  }

  return (
    <div className="rounded-2xl border border-[#dfe7da] bg-[#0d1f13] p-3 text-white">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold">Camera capture</span>
        <button type="button" onClick={closeCamera} className="rounded-lg p-2 text-white/80 hover:bg-white/10" aria-label="Close camera"><X size={18} /></button>
      </div>

      {capturedUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={capturedUrl} alt="Captured soil photograph" className="aspect-[4/3] w-full rounded-xl object-contain" />
      ) : active ? (
        <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full rounded-xl bg-black object-contain" />
      ) : (
        <div className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl bg-[#16281b] px-6 text-center">
          <Camera size={32} className="mb-3 text-[#91c79b]" />
          <p className="text-sm font-medium">{loading ? "Starting camera..." : "Camera is ready to open"}</p>
          <p className="mt-2 max-w-sm text-xs text-white/65">Use HTTPS or localhost and allow camera permission when prompted.</p>
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />

      {error && <p role="alert" className="mt-3 rounded-lg bg-red-950/60 p-3 text-xs text-red-100">{error}</p>}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {!active && !capturedUrl && (
          <button type="button" onClick={startCamera} disabled={loading} className="col-span-2 rounded-lg bg-[#4b9a5c] px-4 py-3 text-sm font-semibold disabled:opacity-50 sm:col-span-3">
            {loading ? "Opening camera..." : "Open camera"}
          </button>
        )}
        {active && (
          <button type="button" onClick={capturePhoto} disabled={!ready} className="col-span-2 rounded-lg bg-[#4b9a5c] px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-3">
            {ready ? "Capture photo" : "Preparing camera..."}
          </button>
        )}
        {capturedUrl && (
          <>
            <button type="button" onClick={retake} className="flex items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-3 text-sm font-semibold">
              <RotateCcw size={16} /> Retake
            </button>
            <button type="button" onClick={useCapturedPhoto} className="rounded-lg bg-[#4b9a5c] px-3 py-3 text-sm font-semibold">
              Use this photo
            </button>
          </>
        )}
      </div>
    </div>
  );
}
