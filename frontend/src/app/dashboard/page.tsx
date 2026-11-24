"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, Camera, FlaskConical, Leaf, Plus, RefreshCw } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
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

  const fetchDashboard = useCallback(() => Promise.all([
    soilRecordsApi.list(),
    soilImagesApi.list(),
    soilRecordsApi.summary(),
  ]), []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextRecords, nextImages, nextSummary] = await fetchDashboard();
      setRecords(nextRecords);
      setImages(nextImages);
      setSummary(nextSummary);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load dashboard data.");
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
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load dashboard data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [fetchDashboard]);
  const averagePh = summary?.average_ph == null
    ? "—"
    : summary.average_ph.toFixed(1);

  const cards = [
    { label: "Total soil records", value: summary?.total_records ?? 0, icon: FlaskConical },
    { label: "Uploaded images", value: images.length, icon: Camera },
    { label: "Average soil pH", value: averagePh, icon: Activity },
    {
      label: "Average nitrogen",
      value: summary?.average_nitrogen == null ? "—" : summary.average_nitrogen.toFixed(1),
      icon: Leaf,
    },
  ];

  const npk = summary?.total_records
    ? [{
        name: "Database average",
        nitrogen: summary.average_nitrogen ?? 0,
        phosphorus: summary.average_phosphorus ?? 0,
        potassium: summary.average_potassium ?? 0,
      }]
    : [];
  const phTrend = records
    .slice()
    .reverse()
    .map((record) => ({ sample: record.sample_code, ph: record.ph }));

  return (
    <DashboardLayout>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#738174]">Overview</p>
          <h1 className="mt-1 text-2xl font-bold">Soil analytics dashboard</h1>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-xl border border-[#dfe6da] bg-white p-3 text-[#718071] disabled:opacity-50" aria-label="Refresh dashboard"><RefreshCw size={18} /></button>
          <Link href="/analysis" className="flex items-center gap-2 rounded-xl bg-[#34794a] px-4 py-3 text-sm font-semibold text-white"><Plus size={17} /> New assessment</Link>
        </div>
      </div>

      {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <section key={card.label} className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-[#718071]">{card.label}</p>
              <span className="rounded-xl bg-[#edf5eb] p-2.5 text-[#34794a]"><card.icon size={18} /></span>
            </div>
            <p className="mt-4 text-3xl font-bold">{loading ? "—" : card.value}</p>
          </section>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">Average NPK measurements</h2>
          {npk.length ? (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={npk}>
                  <CartesianGrid stroke="#edf1ea" vertical={false} />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="nitrogen" fill="#34794a" name="Nitrogen" />
                  <Bar dataKey="phosphorus" fill="#74a65a" name="Phosphorus" />
                  <Bar dataKey="potassium" fill="#9dbb73" name="Potassium" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-[#879287]">Save a soil record to view NPK measurements.</p>
          )}
        </section>
        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">Recorded soil pH</h2>
          {phTrend.length ? (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={phTrend}>
                  <CartesianGrid stroke="#edf1ea" vertical={false} />
                  <XAxis dataKey="sample" hide={phTrend.length > 8} />
                  <YAxis domain={[0, 14]} />
                  <Tooltip />
                  <Line type="monotone" dataKey="ph" stroke="#34794a" strokeWidth={2} dot />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-[#879287]">Save a soil record to view pH values.</p>
          )}
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">Recent soil records</h2>
          {loading ? (
            <p className="py-10 text-center text-sm text-[#879287]">Loading soil records...</p>
          ) : records.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[#879287]">No soil records yet.</p>
              <Link href="/analysis" className="mt-3 inline-block text-sm font-semibold text-[#34794a]">Create the first assessment</Link>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead><tr className="border-b text-xs text-[#879287]"><th className="pb-3">Sample ID</th><th className="pb-3">Farm / Field</th><th className="pb-3">pH</th><th className="pb-3">Date</th></tr></thead>
                <tbody>{records.slice(0, 5).map((record) => (
                  <tr key={record.id} className="border-b last:border-0">
                    <td className="py-4 font-semibold">{record.sample_code}</td>
                    <td className="py-4 text-[#718071]">{record.farm_field || "—"}</td>
                    <td className="py-4">{record.ph}</td>
                    <td className="py-4 text-[#718071]">{new Date(record.created_at).toLocaleDateString("en-IN")}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-5">
          <h2 className="font-bold">Latest uploaded image</h2>
          {loading ? (
            <p className="py-8 text-sm text-[#879287]">Loading image metadata...</p>
          ) : images.length === 0 ? (
            <p className="py-8 text-sm text-[#879287]">No soil images uploaded.</p>
          ) : (
            <div className="mt-4">
              <p className="text-sm font-semibold">{images[0].original_filename || images[0].filename}</p>
              <p className="mt-1 text-xs text-[#879287]">{images[0].processing_status || "Uploaded"} · {new Date(images[0].uploaded_at).toLocaleString("en-IN")}</p>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
