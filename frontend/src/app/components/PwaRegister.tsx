"use client";

import React, { useEffect, useState } from "react";
import { Download, Smartphone, WifiOff, X } from "lucide-react";
import { useI18n } from "../lib/i18n";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "soil_pwa_install_dismissed";

export default function PwaRegister() {
  const { tx } = useI18n();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => undefined);
    }

    const nav = window.navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      nav.standalone === true;
    const isIos =
      /iphone|ipad|ipod/i.test(window.navigator.userAgent) && !isStandalone;
    const wasDismissed = window.localStorage.getItem(DISMISS_KEY) === "1";

    const timer = window.setTimeout(() => {
      setOffline(!window.navigator.onLine);
      setDismissed(wasDismissed);
      if (isIos && !wasDismissed) {
        setShowIosTip(true);
      }
    }, 0);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      if (window.localStorage.getItem(DISMISS_KEY) === "1") return;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
      setDismissed(true);
      window.localStorage.setItem(DISMISS_KEY, "1");
    };

    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setDismissed(true);
      window.localStorage.setItem(DISMISS_KEY, "1");
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    setDeferredPrompt(null);
    setShowIosTip(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <>
      {offline && (
        <div
          role="status"
          className="fixed top-2 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-full bg-[#2A1F0E] border border-[#5B441C] text-[#E8BA67] text-xs font-semibold flex items-center gap-2 shadow-lg max-w-[92vw]"
        >
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {tx("Offline Mode — reconnect to sync or analyze new samples")}
          </span>
        </div>
      )}

      {!dismissed && (deferredPrompt || showIosTip) && (
        <div
          role="region"
          aria-label={tx("Install SoilSense AI")}
          className="fixed bottom-20 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:w-[360px] z-40 rounded-2xl border border-[#29372D] bg-[#111B15]/95 backdrop-blur-lg p-3.5 shadow-2xl flex items-start gap-3"
        >
          <div className="w-9 h-9 rounded-xl bg-[#174B35] border border-[#25A56A]/40 text-[#C5A66A] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[#E8EEE8]">
              {tx("Install SoilSense AI")}
            </p>
            <p className="text-[11px] text-[#9BA99F] mt-0.5 leading-snug">
              {showIosTip
                ? tx("Tap Share → Add to Home Screen to install SoilSense AI on iPhone.")
                : tx("Install on your phone for faster field access & camera use")}
            </p>
            {deferredPrompt && (
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleInstall()}
                  className="ss-btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5 text-[#C5A66A]" />
                  <span>{tx("Install App")}</span>
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label={tx("Close")}
            className="text-[#9BA99F] hover:text-[#E8EEE8] p-1 rounded-lg shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
