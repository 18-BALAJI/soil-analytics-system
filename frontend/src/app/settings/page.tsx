"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Database,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Server,
  ShieldCheck,
  Sliders,
  Terminal,
  UserRound,
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import { API_URL, AuthUser, MlModelStatus, authApi, getHealth, mlApi } from "../lib/api";
import { useI18n } from "../lib/i18n";
import Link from "next/link";

export default function SettingsPage() {
  const { tx, translateTerm } = useI18n();
  const [health, setHealth] = useState<{
    status: string;
    database: string;
    storage?: string;
    version?: string;
    migration_head?: string | null;
  } | null>(null);
  const [mlStatus, setMlStatus] = useState<MlModelStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastCheck, setLastCheck] = useState<string>("");
  const [account, setAccount] = useState<AuthUser | null>(null);

  async function checkSystemHealth() {
    setLoading(true);
    setError("");
    try {
      const [data, ml] = await Promise.all([
        getHealth(),
        mlApi.status().catch(() => null),
      ]);
      setHealth(data);
      setMlStatus(ml);
      setLastCheck(new Date().toLocaleTimeString("en-IN"));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Backend is unreachable.");
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([getHealth(), mlApi.status().catch(() => null)])
      .then(([data, ml]) => {
        if (active) {
          setHealth(data);
          setMlStatus(ml);
          setLastCheck(new Date().toLocaleTimeString("en-IN"));
        }
      })
      .catch((cause) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Backend is unreachable.");
          setHealth(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    authApi.me().then((data) => { if (active) setAccount(data); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  return (
    <DashboardLayout>
      {/* Top Banner */}
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <Sliders size={12} /> {tx("System Diagnostics & Config")}
          </span>
          <h2 className="mt-2 text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            {tx("Platform Settings & Architecture")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {tx("System configuration, database connectivity, and telemetry endpoints")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void checkSystemHealth()}
          disabled={loading}
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-all disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          <span>{loading ? tx("Pinging...") : tx("Ping Services")}</span>
        </button>
      </div>

      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-900"><UserRound size={19} /></span>
            <div><h3 className="text-sm font-semibold text-slate-900">{tx("Account & Security")}</h3><p className="mt-1 text-xs text-slate-500">{tx("Account status, roles, and access control")}</p></div>
          </div>
          <Link href="/forgot-password" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">{tx("Forgot password?")}</Link>
        </div>
        {account ? <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-slate-500">{tx("Name")}</dt><dd className="mt-1 font-medium text-slate-900">{account.full_name}</dd></div>
          <div><dt className="text-slate-500">{tx("Verified")} (Email)</dt><dd className="mt-1 font-medium text-slate-900">{account.email ? `${account.email} · ${account.is_email_verified ? tx("Verified") : tx("Pending")}` : "—"}</dd></div>
          <div><dt className="text-slate-500">{tx("Verified")} (Mobile)</dt><dd className="mt-1 font-medium text-slate-900">{account.phone_number ? `${account.phone_number} · ${account.is_phone_verified ? tx("Verified") : tx("Pending")}` : "—"}</dd></div>
          <div><dt className="text-slate-500">{tx("Role")}</dt><dd className="mt-1 font-medium text-slate-900">{account.roles.join(", ")}</dd></div>
        </dl> : <p className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-500">{tx("Loading account...")}</p>}
      </section>

      {/* Grid of Diagnostic Panels */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Panel 1: Live System Health & Connectivity */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Server size={18} className="text-emerald-600" />
              {tx("Live Infrastructure Health")}
            </h3>
            {lastCheck && (
              <span className="text-[11px] text-slate-400">
                {lastCheck}
              </span>
            )}
          </div>

          {error ? (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
              <p className="font-bold">{tx("Backend Offline")}</p>
              <p className="mt-1 text-rose-700">{error}</p>
            </div>
          ) : health ? (
            <div className="mt-4 space-y-3">
              {/* Backend API */}
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                  <Activity size={17} className="text-emerald-600" />
                  <span>{tx("Backend FastAPI")}</span>
                </div>
                <span
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    health.status === "healthy"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {health.status === "healthy" && <CheckCircle2 size={13} />}
                  {translateTerm(health.status)}
                </span>
              </div>

              {/* PostgreSQL */}
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                  <Database size={17} className="text-teal-600" />
                  <span>{tx("Database Status")}</span>
                </div>
                <span
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    health.database === "connected"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {health.database === "connected" && <CheckCircle2 size={13} />}
                  {translateTerm(health.database)}
                </span>
              </div>

              {/* Local Storage */}
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                  <HardDrive size={17} className="text-slate-500" />
                  <span>{tx("Storage Architecture")}</span>
                </div>
                <span
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    health.storage === "available"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {health.storage === "available" && <CheckCircle2 size={13} />}
                  {health.storage}
                </span>
              </div>

              {/* Alembic Revision Head */}
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
                  <ShieldCheck size={17} className="text-indigo-600" />
                  <span>Alembic Migration Head</span>
                </div>
                <span className="font-mono text-xs font-bold text-slate-700">
                  {health.migration_head || "31a4d8c29e70"}
                </span>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">
              Querying backend endpoints...
            </div>
          )}
        </section>

        {/* Panel 2: Endpoint & Integration Configuration */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Terminal size={18} className="text-teal-600" />
              {tx("API & Environment Configuration")}
            </h3>
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              v1.0.0
            </span>
          </div>

          <dl className="mt-4 space-y-3.5 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">API Gateway Endpoint</dt>
              <dd className="font-mono font-bold text-slate-800">{API_URL}</dd>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">FastAPI Interactive Docs</dt>
              <dd>
                <a
                  href={`${API_URL}/docs`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-emerald-700 hover:underline flex items-center gap-1"
                >
                  <span>Open Swagger UI</span>
                  <ExternalLink size={12} />
                </a>
              </dd>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">ReDoc Documentation</dt>
              <dd>
                <a
                  href={`${API_URL}/redoc`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-teal-700 hover:underline flex items-center gap-1"
                >
                  <span>Open ReDoc</span>
                  <ExternalLink size={12} />
                </a>
              </dd>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">Allowed Image Formats</dt>
              <dd className="font-semibold text-slate-800">JPEG, JPG, PNG</dd>
            </div>

            <div className="flex justify-between items-center py-2">
              <dt className="font-medium text-slate-500">Max Upload Size Limit</dt>
              <dd className="font-semibold text-slate-800">10 MB (10,485,760 bytes)</dd>
            </div>
          </dl>
        </section>

        {/* Panel 3: Machine Learning & Processing Pipeline */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2 border-b border-slate-100 pb-4">
            <Activity size={18} className="text-amber-600" />
            {tx("AI Diagnostics Pipeline Specs")}
          </h3>
          <dl className="mt-4 space-y-3.5 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">Vision Model Dimension</dt>
              <dd className="font-mono font-bold text-slate-800">224 x 224 px (RGB)</dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">Lanczos Resampling</dt>
              <dd className="font-semibold text-emerald-700">Enabled (PIL / OpenCV)</dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">Soil Health Index (SHI)</dt>
              <dd className="font-semibold text-slate-800">0 – 100 Multi-Parameter Model</dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">{tx("Soil Fertility ML + SHAP")}</dt>
              <dd className={`font-semibold ${mlStatus?.soil_fertility_classifier?.available ? "text-emerald-700" : "text-amber-700"}`}>
                {mlStatus?.soil_fertility_classifier
                  ? mlStatus.soil_fertility_classifier.available
                    ? `${tx("Trained & Active")} (${mlStatus.soil_fertility_classifier.algorithm} v${mlStatus.soil_fertility_classifier.model_version})`
                    : mlStatus.soil_fertility_classifier.status
                  : tx("Checking...")}
              </dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">{tx("NPK ML Classifier")}</dt>
              <dd className={`font-semibold ${mlStatus?.available ? "text-emerald-700" : "text-amber-700"}`}>
                {mlStatus ? mlStatus.status : tx("Checking...")}
              </dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">NPK Concentration Regression (LUCAS)</dt>
              <dd className={`font-semibold ${mlStatus?.npk_regression?.available ? "text-emerald-700" : "text-amber-700"}`}>
                {mlStatus?.npk_regression
                  ? mlStatus.npk_regression.available
                    ? `${tx("Trained & Active")} (${mlStatus.npk_regression.targets?.join(", ") || "N/P/K"})`
                    : mlStatus.npk_regression.status
                  : tx("Checking...")}
              </dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">{tx("Soil Fertility Model")}</dt>
              <dd className="font-mono font-bold text-emerald-700">
                {mlStatus?.soil_fertility_classifier?.available &&
                typeof mlStatus.soil_fertility_classifier.test_metrics?.accuracy === "number"
                  ? `${(mlStatus.soil_fertility_classifier.test_metrics.accuracy * 100).toFixed(1)}% Test Acc (880 SHC)`
                  : mlStatus?.model_version || tx("Not Trained")}
              </dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">{tx("CNN Vision Classifier")}</dt>
              <dd className={`font-semibold ${mlStatus?.cnn_soil_classifier?.available ? "text-emerald-700" : "text-amber-700"}`}>
                {mlStatus?.cnn_soil_classifier
                  ? mlStatus.cnn_soil_classifier.available
                    ? `${tx("Trained & Active")} (${mlStatus.cnn_soil_classifier.backbone || "resnet18"} v${mlStatus.cnn_soil_classifier.model_version})`
                    : mlStatus.cnn_soil_classifier.status
                  : tx("Checking...")}
              </dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">{tx("Foliar NPK CNN Classifier")}</dt>
              <dd className={`font-semibold ${mlStatus?.foliar_npk_classifier?.available ? "text-emerald-700" : "text-amber-700"}`}>
                {mlStatus?.foliar_npk_classifier
                  ? mlStatus.foliar_npk_classifier.available
                    ? `${tx("Trained & Active")} (${mlStatus.foliar_npk_classifier.backbone || "resnet18"} v${mlStatus.foliar_npk_classifier.model_version})`
                    : mlStatus.foliar_npk_classifier.status
                  : tx("Checking...")}
              </dd>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-slate-100">
              <dt className="font-medium text-slate-500">Storage Backend Adapter</dt>
              <dd className="font-mono font-bold text-slate-800 uppercase">
                {mlStatus?.storage?.backend || "local"}
              </dd>
            </div>
            <div className="flex justify-between items-center py-2">
              <dt className="font-medium text-slate-500">Crop Suitability Database</dt>
              <dd className="font-semibold text-slate-800">10 Major Agricultural Crops</dd>
            </div>
          </dl>
        </section>

        {/* Panel 4: Quick Launch Commands */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2 border-b border-slate-100 pb-4">
            <Terminal size={18} className="text-slate-700" />
            {tx("Quick Service Startup")}
          </h3>
          <div className="mt-4 space-y-3">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                Start Backend Server (Port 8010)
              </p>
              <pre className="mt-1 rounded-xl bg-slate-900 p-3 text-[11px] font-mono text-emerald-400 overflow-x-auto">
                python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8010
              </pre>
            </div>

            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                Start Frontend Application (Port 3000)
              </p>
              <pre className="mt-1 rounded-xl bg-slate-900 p-3 text-[11px] font-mono text-emerald-400 overflow-x-auto">
                cd frontend; npm run dev
              </pre>
            </div>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
