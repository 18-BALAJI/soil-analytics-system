"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Database, Server } from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import { API_URL, getHealth } from "../lib/api";

export default function SettingsPage() {
  const [health, setHealth] = useState<{
    status: string;
    database: string;
    storage?: string;
    version?: string;
    migration_head?: string | null;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getHealth().then(setHealth).catch((cause) => setError(cause instanceof Error ? cause.message : "Backend unavailable."));
  }, []);

  return (
    <DashboardLayout>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#738174]">Configuration</p>
        <h1 className="mt-1 text-2xl font-bold">Settings</h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">Application information</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex justify-between gap-4 border-b border-[#eef1ea] pb-3"><dt className="text-[#718071]">Application</dt><dd className="font-semibold">SoilSense AI</dd></div>
            <div className="flex justify-between gap-4 border-b border-[#eef1ea] pb-3"><dt className="text-[#718071]">API base URL</dt><dd className="break-all text-right font-mono text-xs">{API_URL}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#718071]">API documentation</dt><dd><a className="font-semibold text-[#34794a]" href={`${API_URL}/docs`} target="_blank" rel="noreferrer">Open Swagger</a></dd></div>
          </dl>
        </section>

        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">System status</h2>
          {error ? (
            <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
          ) : health ? (
            <div className="mt-5 space-y-3">
              <div className="flex items-center justify-between rounded-xl bg-[#f7f9f5] p-3"><span className="flex items-center gap-2 text-sm"><Server size={17} /> Backend</span><span className={`flex items-center gap-1 text-xs font-semibold ${health.status === "healthy" ? "text-[#34794a]" : "text-red-600"}`}>{health.status === "healthy" && <CheckCircle2 size={14} />}{health.status}</span></div>
              <div className="flex items-center justify-between rounded-xl bg-[#f7f9f5] p-3"><span className="flex items-center gap-2 text-sm"><Database size={17} /> Database</span><span className={`text-xs font-semibold ${health.database === "connected" ? "text-[#34794a]" : "text-red-600"}`}>{health.database}</span></div>
              <div className="flex items-center justify-between rounded-xl bg-[#f7f9f5] p-3"><span className="text-sm">Storage</span><span className={`text-xs font-semibold ${health.storage === "available" ? "text-[#34794a]" : "text-red-600"}`}>{health.storage || "unknown"}</span></div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-[#879287]">Checking system status...</p>
          )}
        </section>

        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">Image upload</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-[#718071]">Supported formats</dt><dd className="font-semibold">JPEG, JPG, PNG</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#718071]">Maximum file size</dt><dd className="font-semibold">10 MB</dd></div>
          </dl>
        </section>

        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">Interface</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-[#718071]">Navigation</dt><dd className="font-semibold">Responsive drawer</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#718071]">Camera fallback</dt><dd className="font-semibold">Mobile environment camera</dd></div>
          </dl>
        </section>
      </div>
    </DashboardLayout>
  );
}
