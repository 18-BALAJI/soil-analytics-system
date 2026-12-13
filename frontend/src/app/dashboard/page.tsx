"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  Camera,
  Eye,
  FileSpreadsheet,
  FlaskConical,
  Leaf,
  Plus,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import DashboardLayout from "../components/DashboardLayout";
import {
  MlModelStatus,
  SoilImage,
  SoilRecord,
  SoilSummary,
  SoilTrendReport,
  mlApi,
  soilImagesApi,
  soilRecordsApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";

export default function DashboardPage() {
  const { t, tx, translateTerm, lang } = useI18n();
  const [records, setRecords] = useState<SoilRecord[]>([]);
  const [images, setImages] = useState<SoilImage[]>([]);
  const [summary, setSummary] = useState<SoilSummary | null>(null);
  const [mlStatus, setMlStatus] = useState<MlModelStatus | null>(null);
  const [trends, setTrends] = useState<SoilTrendReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(
    () =>
      Promise.all([
        soilRecordsApi.list(),
        soilImagesApi.list(),
        soilRecordsApi.summary(),
        mlApi.status().catch(() => null),
        soilRecordsApi.trends().catch(() => null),
      ]),
    [],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextRecords, nextImages, nextSummary, nextMlStatus, nextTrends] = await fetchDashboard();
      setRecords(nextRecords);
      setImages(nextImages);
      setSummary(nextSummary);
      setMlStatus(nextMlStatus);
      setTrends(nextTrends);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load dashboard data.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchDashboard]);

  useEffect(() => {
    let active = true;
    fetchDashboard()
      .then(([nextRecords, nextImages, nextSummary, nextMlStatus, nextTrends]) => {
        if (!active) return;
        setRecords(nextRecords);
        setImages(nextImages);
        setSummary(nextSummary);
        setMlStatus(nextMlStatus);
        setTrends(nextTrends);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load dashboard data.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchDashboard]);

  // Derived KPI metrics
  const totalCount = summary?.total_records ?? records.length;
  const avgPh = summary?.average_ph != null ? summary.average_ph.toFixed(1) : "—";
  const avgN = summary?.average_nitrogen != null ? summary.average_nitrogen.toFixed(0) : "—";
  const avgP = summary?.average_phosphorus != null ? summary.average_phosphorus.toFixed(0) : "—";
  const avgK = summary?.average_potassium != null ? summary.average_potassium.toFixed(0) : "—";
  const avgMoist = summary?.average_moisture != null ? summary.average_moisture.toFixed(0) : "—";

  // pH Status Evaluation
  let phCategory = "Neutral";
  let phColor = "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (summary?.average_ph != null) {
    if (summary.average_ph < 6.0) {
      phCategory = "Acidic";
      phColor = "text-amber-700 bg-amber-50 border-amber-200";
    } else if (summary.average_ph > 7.5) {
      phCategory = "Alkaline";
      phColor = "text-blue-700 bg-blue-50 border-blue-200";
    } else {
      phCategory = "Optimal";
      phColor = "text-emerald-700 bg-emerald-50 border-emerald-200";
    }
  }

  // Chart data: Macronutrients comparison vs Ideal target
  const npkChartData = summary?.total_records
    ? [
        {
          nutrient: tx("Nitrogen (N)"),
          current: summary.average_nitrogen ?? 0,
          ideal: 140,
          unit: "mg/kg",
        },
        {
          nutrient: tx("Phosphorus (P)"),
          current: summary.average_phosphorus ?? 0,
          ideal: 45,
          unit: "mg/kg",
        },
        {
          nutrient: tx("Potassium (K)"),
          current: summary.average_potassium ?? 0,
          ideal: 100,
          unit: "mg/kg",
        },
      ]
    : [];

  // Chart data: pH trend across recorded samples
  const phTrendData = records
    .slice()
    .reverse()
    .map((record) => ({
      sample: record.sample_code,
      ph: record.ph,
      moisture: record.moisture,
      om: record.organic_matter,
    }));

  return (
    <DashboardLayout>
      {/* Top Banner / Actions Bar */}
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <Sparkles size={12} /> {tx("Rule-Based Advisory Active")}
            </span>
            {mlStatus?.soil_fertility_classifier?.available && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                {tx("Soil Fertility ML + SHAP")}: v{mlStatus.soil_fertility_classifier.model_version}
              </span>
            )}
            {mlStatus && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  mlStatus.available
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {tx("NPK ML Classifier")}:{" "}
                {mlStatus.available
                  ? `v${mlStatus.model_version}`
                  : tx(mlStatus.status)}
              </span>
            )}
          </div>
          <h2 className="mt-2 text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            {t("dash_heading")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {t("dash_sub")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-all disabled:opacity-50"
            title="Refresh telemetry"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>{tx("Sync")}</span>
          </button>

          <a
            href={soilRecordsApi.exportCsvUrl()}
            download
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-all"
          >
            <FileSpreadsheet size={15} className="text-emerald-600" />
            <span>{tx("Export CSV")}</span>
          </a>

          <Link
            href="/analysis"
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 transition-all"
          >
            <Plus size={16} />
            <span>{tx("New Soil Test")}</span>
          </Link>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-800 backdrop-blur-sm"
        >
          <AlertCircle size={20} className="text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Backend Connection Notice</p>
            <p className="mt-0.5 text-rose-700 text-xs">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            className="text-xs font-bold text-rose-800 underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Stat Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Total Records */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {tx("Total Test Samples")}
            </p>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <FlaskConical size={20} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
              {loading ? "—" : totalCount}
            </span>
            <span className="text-xs font-medium text-slate-500">{tx("samples")}</span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span>{tx("Verified in PostgreSQL")}</span>
            <span className="font-semibold text-emerald-600">{tx("100% indexed")}</span>
          </div>
        </div>

        {/* Card 2: Soil pH Average */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {tx("Average Soil pH")}
            </p>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Activity size={20} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
              {loading ? "—" : avgPh}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${phColor}`}
            >
              {tx(phCategory)}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span>{tx("Ideal range")}</span>
            <span className="font-semibold text-slate-700">6.0 – 7.5 pH</span>
          </div>
        </div>

        {/* Card 3: Macronutrients (NPK) Status */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {tx("Macronutrient Mean (N-P-K)")}
            </p>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Leaf size={20} />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-sm font-bold text-slate-800">
            <span className="rounded-lg bg-slate-100 px-2 py-1">N: {avgN}</span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">P: {avgP}</span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">K: {avgK}</span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span>{tx("Standard unit")}</span>
            <span className="font-semibold text-slate-700">{tx("mg/kg soil")}</span>
          </div>
        </div>

        {/* Card 4: Soil Vision / Imagery */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {tx("Imagery & Moisture")}
            </p>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Camera size={20} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
                {loading ? "—" : images.length}
              </span>
              <span className="text-xs font-medium text-slate-500">{tx("photos")}</span>
            </div>
            <div className="text-right text-xs">
              <span className="font-bold text-slate-700">{avgMoist}%</span>
              <span className="text-slate-400 block text-[10px]">{tx("Avg Moisture")}</span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span>{tx("Preprocessed 224x224")}</span>
            <Link
              href="/images"
              className="font-semibold text-sky-600 hover:text-sky-700 flex items-center gap-0.5"
            >
              {tx("Gallery")} &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Visual Analytics Grid: Charts Section */}
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* Chart 1: NPK Comparison Chart */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <BarChart3 size={18} className="text-emerald-600" />
                {tx("Macronutrient Benchmark Comparison")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tx("Current field average vs. ideal baseline targets for fertile soil")}
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
              {tx("NPK Analysis")}
            </span>
          </div>

          {npkChartData.length > 0 ? (
            <div className="mt-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={npkChartData}
                  margin={{ top: 10, right: 10, left: -15, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="nutrient"
                    tick={{ fontSize: 12, fill: "#64748b" }}
                    axisLine={{ stroke: "#e2e8f0" }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={{ stroke: "#e2e8f0" }}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderRadius: "12px",
                      border: "1px solid #e2e8f0",
                      boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.08)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }}
                  />
                  <Bar
                    dataKey="current"
                    name={tx("Current Mean (mg/kg)")}
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="ideal"
                    name={tx("Agronomic Target")}
                    fill="#94a3b8"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-20 text-center">
              <FlaskConical size={32} className="mx-auto text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-600">
                {tx("No macronutrient records available yet.")}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {tx("Add your first sample to plot live benchmarks.")}
              </p>
            </div>
          )}
        </section>

        {/* Chart 2: Soil pH & Moisture Distribution */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <TrendingUp size={18} className="text-teal-600" />
                {tx("Soil pH & Moisture Curve")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {tx("Tracking chemical reaction trends across recent field samples")}
              </p>
            </div>
            <span className="rounded-md bg-teal-50 px-2 py-1 text-[10px] font-bold text-teal-700">
              {tx("Optimal: 6.0 - 7.5")}
            </span>
          </div>

          {phTrendData.length > 0 ? (
            <div className="mt-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={phTrendData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="sample"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={{ stroke: "#e2e8f0" }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[4, 10]}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={{ stroke: "#e2e8f0" }}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderRadius: "12px",
                      border: "1px solid #e2e8f0",
                      boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.08)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }}
                  />
                  <ReferenceLine
                    y={6.0}
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    label={{
                      value: tx("Min Ideal (6.0)"),
                      fill: "#10b981",
                      fontSize: 10,
                      position: "insideBottomLeft",
                    }}
                  />
                  <ReferenceLine
                    y={7.5}
                    stroke="#047857"
                    strokeDasharray="4 4"
                    label={{
                      value: tx("Max Ideal (7.5)"),
                      fill: "#047857",
                      fontSize: 10,
                      position: "insideTopLeft",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ph"
                    name={tx("pH Level")}
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    dot={{ fill: "#0d9488", strokeWidth: 2, r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="py-20 text-center">
              <Activity size={32} className="mx-auto text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-600">
                {tx("No pH data recorded yet.")}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {tx("Add your first sample to plot live benchmarks.")}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Long-Term Soil Degradation Trend Predictor Card */}
      {trends && (
        <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                <TrendingUp size={18} className="text-emerald-600" />
                {t("degradation_title")}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{t("degradation_sub")}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                {tx("Samples")}: {trends.sample_count}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  (trends.degradation_risk_index ?? 0) >= 60
                    ? "bg-rose-100 text-rose-800"
                    : (trends.degradation_risk_index ?? 0) >= 30
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {tx("Risk Index")}: {trends.degradation_risk_index ?? "—"} / 100 · {translateTerm(trends.risk_level)}
              </span>
            </div>
          </div>

          {trends.sample_count > 0 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {(["nitrogen", "phosphorus", "potassium", "ph", "organic_matter", "moisture"] as const).map((metric) => {
                const item = trends.trends[metric];
                if (!item) return null;
                const metricLabel =
                  metric === "nitrogen" ? tx("Nitrogen (N)")
                  : metric === "phosphorus" ? tx("Phosphorus (P)")
                  : metric === "potassium" ? tx("Potassium (K)")
                  : metric === "ph" ? "pH"
                  : metric === "organic_matter" ? tx("Organic Matter")
                  : tx("Moisture");
                return (
                  <div key={metric} className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3">
                    <span className="text-[11px] font-bold uppercase text-slate-400 block">
                      {metricLabel}
                    </span>
                    <span className="text-base font-extrabold text-slate-900 mt-0.5 block">
                      {item.latest}
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-1">
                      {tx("Next est")}: <strong className="text-slate-800">{item.projected_next}</strong>
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase mt-0.5 inline-block ${
                        item.direction === "declining"
                          ? "text-amber-700"
                          : item.direction === "increasing"
                          ? "text-emerald-700"
                          : "text-slate-500"
                      }`}
                    >
                      {translateTerm(item.direction)} ({item.slope_per_sample >= 0 ? "+" : ""}{item.slope_per_sample})
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {trends.recommendations.length > 0 && (
            <div className="mt-4 rounded-xl bg-emerald-50/60 border border-emerald-100 p-3 text-xs text-emerald-950">
              <strong className="font-bold">{tx("Trend Guidance")}: </strong>
              {trends.recommendations.join(" ")}
            </div>
          )}
        </section>
      )}

      {/* Recent Field Assessments Table */}
      <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 p-6 gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {tx("Recent Laboratory Assessments")}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {tx("Latest 5 analytical records persisted in relational storage")}
            </p>
          </div>
          <Link
            href="/records"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
          >
            <span>{tx("View All Records")}</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {records.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">
            {loading ? tx("Fetching soil records...") : tx("No soil assessments found. Begin a new test to generate insights.")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3.5 px-6">{tx("Sample ID")}</th>
                  <th className="py-3.5 px-6">{tx("Field / Location")}</th>
                  <th className="py-3.5 px-6">{tx("NPK (mg/kg)")}</th>
                  <th className="py-3.5 px-6">{tx("pH Status")}</th>
                  <th className="py-3.5 px-6">{tx("Organic Matter")}</th>
                  <th className="py-3.5 px-6">{tx("Moisture")}</th>
                  <th className="py-3.5 px-6">{tx("Recorded Date")}</th>
                  <th className="py-3.5 px-6 text-right">{tx("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.slice(0, 5).map((record) => {
                  const isOptimalPh = record.ph >= 6.0 && record.ph <= 7.5;
                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-slate-50/60 transition-colors"
                    >
                      <td className="py-4 px-6 font-bold text-slate-900">
                        <Link
                          href={`/records?view=${record.id}`}
                          className="hover:text-emerald-700 hover:underline"
                        >
                          {record.sample_code}
                        </Link>
                      </td>
                      <td className="py-4 px-6 text-slate-600 font-medium">
                        {record.farm_field || "—"}
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">
                            N {record.nitrogen}
                          </span>
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 text-teal-800">
                            P {record.phosphorus}
                          </span>
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
                            K {record.potassium}
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold border ${
                            isOptimalPh
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : record.ph < 6.0
                              ? "bg-amber-50 text-amber-700 border-amber-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                          }`}
                        >
                          {record.ph.toFixed(1)} pH ·{" "}
                          {isOptimalPh
                            ? tx("Optimal")
                            : record.ph < 6.0
                            ? tx("Acidic")
                            : tx("Alkaline")}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-slate-600 font-semibold">
                        {record.organic_matter}%
                      </td>
                      <td className="py-4 px-6 text-slate-600 font-semibold">
                        {record.moisture}%
                      </td>
                      <td className="py-4 px-6 text-slate-400 text-xs">
                        {new Date(record.created_at).toLocaleDateString(lang === "en" ? "en-IN" : lang, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <Link
                          href={`/records?view=${record.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-700 shadow-2xs"
                        >
                          <Eye size={13} />
                          <span>{tx("Advisory")}</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardLayout>
  );
}
