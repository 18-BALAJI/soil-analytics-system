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
  SoilImage,
  SoilRecord,
  SoilSummary,
  soilImagesApi,
  soilRecordsApi,
} from "../lib/api";

export default function DashboardPage() {
  const [records, setRecords] = useState<SoilRecord[]>([]);
  const [images, setImages] = useState<SoilImage[]>([]);
  const [summary, setSummary] = useState<SoilSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(
    () =>
      Promise.all([
        soilRecordsApi.list(),
        soilImagesApi.list(),
        soilRecordsApi.summary(),
      ]),
    [],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextRecords, nextImages, nextSummary] = await fetchDashboard();
      setRecords(nextRecords);
      setImages(nextImages);
      setSummary(nextSummary);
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
      .then(([nextRecords, nextImages, nextSummary]) => {
        if (!active) return;
        setRecords(nextRecords);
        setImages(nextImages);
        setSummary(nextSummary);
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
          nutrient: "Nitrogen (N)",
          current: summary.average_nitrogen ?? 0,
          ideal: 140,
          unit: "mg/kg",
        },
        {
          nutrient: "Phosphorus (P)",
          current: summary.average_phosphorus ?? 0,
          ideal: 45,
          unit: "mg/kg",
        },
        {
          nutrient: "Potassium (K)",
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
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <Sparkles size={12} /> AI Soil Intelligence Engine Active
          </span>
          <h2 className="mt-2 text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            Soil Health Command Center
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Real-time telemetry and agronomical diagnostic benchmarks across surveyed fields.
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
            <span>Sync</span>
          </button>

          <a
            href={soilRecordsApi.exportCsvUrl()}
            download
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-all"
          >
            <FileSpreadsheet size={15} className="text-emerald-600" />
            <span>Export CSV</span>
          </a>

          <Link
            href="/analysis"
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 transition-all"
          >
            <Plus size={16} />
            <span>New Soil Test</span>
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
              Total Test Samples
            </p>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <FlaskConical size={20} />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900 tracking-tight">
              {loading ? "—" : totalCount}
            </span>
            <span className="text-xs font-medium text-slate-500">samples</span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span>Verified in PostgreSQL</span>
            <span className="font-semibold text-emerald-600">100% indexed</span>
          </div>
        </div>

        {/* Card 2: Soil pH Average */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Average Soil pH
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
              {phCategory}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span>Ideal range</span>
            <span className="font-semibold text-slate-700">6.0 – 7.5 pH</span>
          </div>
        </div>

        {/* Card 3: Macronutrients (NPK) Status */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Macronutrient Mean (N-P-K)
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
            <span>Standard unit</span>
            <span className="font-semibold text-slate-700">mg/kg soil</span>
          </div>
        </div>

        {/* Card 4: Soil Vision / Imagery */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Imagery & Moisture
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
              <span className="text-xs font-medium text-slate-500">photos</span>
            </div>
            <div className="text-right text-xs">
              <span className="font-bold text-slate-700">{avgMoist}%</span>
              <span className="text-slate-400 block text-[10px]">Avg Moisture</span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
            <span>Preprocessed 224x224</span>
            <Link
              href="/images"
              className="font-semibold text-sky-600 hover:text-sky-700 flex items-center gap-0.5"
            >
              Gallery &rarr;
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
                Macronutrient Benchmark Comparison
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Current field average vs. ideal baseline targets for fertile soil
              </p>
            </div>
            <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
              NPK Analysis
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
                    name="Current Mean (mg/kg)"
                    fill="#059669"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="ideal"
                    name="Agronomic Target"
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
                No Nutrient Telemetry Available
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Submit a new soil assessment to render the NPK benchmark chart.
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
                Soil pH & Moisture Curve
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tracking chemical reaction trends across recent field samples
              </p>
            </div>
            <span className="rounded-md bg-teal-50 px-2 py-1 text-[10px] font-bold text-teal-700">
              Optimal: 6.0 – 7.5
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
                      value: "Min Ideal (6.0)",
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
                      value: "Max Ideal (7.5)",
                      fill: "#047857",
                      fontSize: 10,
                      position: "insideTopLeft",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ph"
                    name="pH Level"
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
                No pH Trend Data Recorded
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Log field data to visualize temporal and spatial pH shifts.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Recent Field Assessments Table */}
      <section className="mt-8 rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 p-6 gap-3">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Recent Soil Assessments
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest soil nutrient tests saved in the central database
            </p>
          </div>
          <Link
            href="/records"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800"
          >
            <span>View All Historical Records</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {records.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-400">
            {loading ? "Loading soil records..." : "No soil assessments recorded yet."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3.5 px-6">Sample ID</th>
                  <th className="py-3.5 px-6">Farm / Field</th>
                  <th className="py-3.5 px-6">N-P-K (mg/kg)</th>
                  <th className="py-3.5 px-6">pH Status</th>
                  <th className="py-3.5 px-6">Organic Matter</th>
                  <th className="py-3.5 px-6">Moisture</th>
                  <th className="py-3.5 px-6">Date</th>
                  <th className="py-3.5 px-6 text-right">Action</th>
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
                            ? "Optimal"
                            : record.ph < 6.0
                            ? "Acidic"
                            : "Alkaline"}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-slate-600 font-semibold">
                        {record.organic_matter}%
                      </td>
                      <td className="py-4 px-6 text-slate-600 font-semibold">
                        {record.moisture}%
                      </td>
                      <td className="py-4 px-6 text-slate-400 text-xs">
                        {new Date(record.created_at).toLocaleDateString("en-IN", {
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
                          <span>Advisory</span>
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
