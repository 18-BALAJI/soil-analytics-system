"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FlaskConical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import {
  FullAssessmentResult,
  SoilAdvisory,
  SoilRecord,
  advisoryApi,
  assessmentsApi,
  soilRecordsApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";

function RecordsContent() {
  const { lang, t, tx, translateTerm } = useI18n();
  const searchParams = useSearchParams();
  const [records, setRecords] = useState<SoilRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<SoilRecord | null>(null);
  const [advisory, setAdvisory] = useState<SoilAdvisory | null>(null);
  const [fullAssessment, setFullAssessment] = useState<FullAssessmentResult | null>(null);
  const [loadingAdvisory, setLoadingAdvisory] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editSuccess, setEditSuccess] = useState(false);
  const [activeFilter, setActiveFilter] = useState<"all" | "optimal" | "acidic" | "alkaline">("all");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await soilRecordsApi.list(search);
      setRecords(data);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load soil records.",
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    let active = true;
    soilRecordsApi
      .list(search)
      .then((data) => {
        if (active) {
          setRecords(data);
          setLoading(false);
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load soil records.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [search]);

  // Load advisory & full multimodal diagnostics when a record is selected
  async function openRecordModal(record: SoilRecord) {
    setSelectedRecord(record);
    setIsEditing(false);
    setEditSuccess(false);
    setFullAssessment(null);
    setLoadingAdvisory(true);
    try {
      const [advRes, assessRes] = await Promise.allSettled([
        soilRecordsApi.advisory(record.id),
        assessmentsApi.get(record.id),
      ]);
      setAdvisory(advRes.status === "fulfilled" ? advRes.value : null);
      setFullAssessment(assessRes.status === "fulfilled" ? assessRes.value : null);
    } finally {
      setLoadingAdvisory(false);
    }
  }

  async function toggleSpeakRecord() {
    if (!selectedRecord) return;
    if (speaking) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      audioRef.current?.pause();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    try {
      const res = await advisoryApi.speak({
        nitrogen: selectedRecord.nitrogen,
        phosphorus: selectedRecord.phosphorus,
        potassium: selectedRecord.potassium,
        ph: selectedRecord.ph,
        organic_matter: selectedRecord.organic_matter,
        moisture: selectedRecord.moisture,
        language: lang,
      });
      if (res.audio_base64 && res.mime_type) {
        const audio = new Audio(`data:${res.mime_type};base64,${res.audio_base64}`);
        audioRef.current = audio;
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        await audio.play();
        return;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(res.text);
        utter.lang = res.language_code;
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
        return;
      }
      setSpeaking(false);
    } catch {
      setSpeaking(false);
    }
  }

  // Handle URL query param: e.g. /records?view=4
  useEffect(() => {
    const viewId = searchParams.get("view");
    if (viewId && records.length > 0) {
      const target = records.find((r) => r.id === Number(viewId));
      if (target && selectedRecord?.id !== target.id) {
        void Promise.resolve().then(() => openRecordModal(target));
      }
    }
  }, [searchParams, records, selectedRecord?.id]);

  async function removeRecord(record: SoilRecord) {
    if (
      !window.confirm(
        `Are you sure you want to permanently delete soil record "${record.sample_code}"?`,
      )
    )
      return;
    try {
      await soilRecordsApi.remove(record.id);
      if (selectedRecord?.id === record.id) {
        setSelectedRecord(null);
      }
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to delete the soil record.",
      );
    }
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRecord) return;
    const form = new FormData(event.currentTarget);
    try {
      const updated = await soilRecordsApi.update(selectedRecord.id, {
        sample_code: String(form.get("sample_code") || selectedRecord.sample_code).trim(),
        farm_field: String(form.get("farm_field") || "") || null,
        nitrogen: Number(form.get("nitrogen")),
        phosphorus: Number(form.get("phosphorus")),
        potassium: Number(form.get("potassium")),
        ph: Number(form.get("ph")),
        organic_matter: Number(form.get("organic_matter")),
        moisture: Number(form.get("moisture")),
      });
      setSelectedRecord(updated);
      setIsEditing(false);
      setEditSuccess(true);
      const adv = await soilRecordsApi.advisory(updated.id);
      setAdvisory(adv);
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to update the soil record.",
      );
    }
  }

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (activeFilter === "optimal") return r.ph >= 6.0 && r.ph <= 7.5;
      if (activeFilter === "acidic") return r.ph < 6.0;
      if (activeFilter === "alkaline") return r.ph > 7.5;
      return true;
    });
  }, [records, activeFilter]);

  return (
    <DashboardLayout>
      {/* Top Banner & Control Actions */}
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <FlaskConical size={12} /> Soil Test Database
          </span>
          <h2 className="mt-2 text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            Field Test Repository
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Search, filter, inspect agronomical advisories, and export soil test telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-all disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>{tx("Sync")}</span>
          </button>

          <a
            href={soilRecordsApi.exportCsvUrl()}
            download
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-all"
          >
            <FileSpreadsheet size={15} className="text-emerald-600" />
            <span>{tx("Download CSV")}</span>
          </a>

          <Link
            href="/analysis"
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 transition-all"
          >
            <Plus size={16} />
            <span>{tx("New Assessment")}</span>
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-sm text-rose-800"
        >
          <AlertCircle size={20} className="text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Error Notice</p>
            <p className="mt-0.5 text-rose-700 text-xs">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-xs font-bold text-rose-800 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Search input */}
        <div className="relative w-full sm:max-w-md">
          <Search
            size={16}
            className="absolute left-3.5 top-3.5 text-slate-400"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tx("Search by Sample ID or Farm Field...")}
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 shadow-2xs transition-all"
          />
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 self-start sm:self-auto overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">
            {tx("Filter:")}
          </span>
          {[
            { id: "all", label: `${tx("All")} (${records.length})` },
            { id: "optimal", label: tx("Optimal pH") },
            { id: "acidic", label: tx("Acidic (<6)") },
            { id: "alkaline", label: tx("Alkaline (>7.5)") },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilter(tab.id as typeof activeFilter)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                activeFilter === tab.id
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Records Table Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center">
            <RefreshCw size={28} className="mx-auto text-emerald-600 animate-spin" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              {tx("Fetching soil records...")}
            </p>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-20 text-center">
            <FlaskConical size={32} className="mx-auto text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-700">
              {search ? tx("No records match your query") : tx("No Soil Records Stored")}
            </p>
            <p className="mt-1 text-xs text-slate-400 max-w-sm mx-auto">
              {search
                ? tx("Try clearing the search input or choosing a different filter.")
                : tx("Create your first soil assessment to begin tracking field health.")}
            </p>
            <Link
              href="/analysis"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              <Plus size={14} />
              <span>{tx("Create Assessment")}</span>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3.5 px-6">{tx("Sample ID")}</th>
                  <th className="py-3.5 px-6">{tx("Farm / Field")}</th>
                  <th className="py-3.5 px-6">{tx("NPK (mg/kg)")}</th>
                  <th className="py-3.5 px-6">{tx("pH Status")}</th>
                  <th className="py-3.5 px-6">{tx("Organic Matter")}</th>
                  <th className="py-3.5 px-6">{tx("Moisture")}</th>
                  <th className="py-3.5 px-6">{tx("Recorded Date")}</th>
                  <th className="py-3.5 px-6 text-right">{tx("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((record) => {
                  const isOptimalPh = record.ph >= 6.0 && record.ph <= 7.5;
                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-4 px-6 font-bold text-slate-900">
                        <button
                          type="button"
                          onClick={() => openRecordModal(record)}
                          className="hover:text-emerald-700 hover:underline text-left"
                        >
                          {record.sample_code}
                        </button>
                      </td>
                      <td className="py-4 px-6 text-slate-600 font-medium">
                        {record.farm_field || "—"}
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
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
                      <td className="py-4 px-6 text-slate-700 font-semibold">
                        {record.organic_matter}%
                      </td>
                      <td className="py-4 px-6 text-slate-700 font-semibold">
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
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openRecordModal(record)}
                            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-emerald-700 shadow-2xs"
                            title={tx("Advisory")}
                          >
                            <Eye size={13} />
                            <span>{tx("Advisory")}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRecord(record)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                            title={`Delete record ${record.sample_code}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Record Inspection & AI Advisory Modal Drawer */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  {tx("Soil Diagnostic Report")}
                </span>
                <h3 className="text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
                  {selectedRecord.sample_code}
                  {loadingAdvisory && (
                    <span className="text-xs font-normal text-emerald-600 animate-pulse">
                      ({tx("Evaluating...")})
                    </span>
                  )}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleSpeakRecord()}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                    speaking
                      ? "bg-rose-600 text-white"
                      : "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  }`}
                >
                  {speaking ? <Square size={12} /> : <Volume2 size={13} />}
                  <span>{speaking ? t("stop_audio") : t("listen_advisory")}</span>
                </button>
                <a
                  href={soilRecordsApi.reportPdfUrl(selectedRecord.id)}
                  download
                  className="flex items-center gap-1.5 rounded-xl bg-[#174b35] px-3 py-2 text-xs font-semibold text-white hover:bg-[#103c2a] transition-all"
                >
                  <FileSpreadsheet size={13} />
                  <span>{tx("PDF Report")}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setIsEditing(!isEditing)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                    isEditing
                      ? "bg-slate-100 text-slate-700"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Pencil size={13} />
                  <span>{isEditing ? tx("Cancel Edit") : tx("Edit Values")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {editSuccess && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 size={16} /> Changes saved successfully!
                </div>
              )}

              {/* Edit Mode Form */}
              {isEditing ? (
                <form onSubmit={saveEdit} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Sample ID")}
                      </label>
                      <input
                        name="sample_code"
                        defaultValue={selectedRecord.sample_code}
                        required
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Farm / Field")}
                      </label>
                      <input
                        name="farm_field"
                        defaultValue={selectedRecord.farm_field || ""}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Nitrogen (N)")} (mg/kg)
                      </label>
                      <input
                        name="nitrogen"
                        type="number"
                        step="any"
                        defaultValue={selectedRecord.nitrogen}
                        required
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Phosphorus (P)")} (mg/kg)
                      </label>
                      <input
                        name="phosphorus"
                        type="number"
                        step="any"
                        defaultValue={selectedRecord.phosphorus}
                        required
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Potassium (K)")} (mg/kg)
                      </label>
                      <input
                        name="potassium"
                        type="number"
                        step="any"
                        defaultValue={selectedRecord.potassium}
                        required
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Soil pH (0 - 14)")}
                      </label>
                      <input
                        name="ph"
                        type="number"
                        step="0.1"
                        defaultValue={selectedRecord.ph}
                        required
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Organic Matter (%)")}
                      </label>
                      <input
                        name="organic_matter"
                        type="number"
                        step="0.1"
                        defaultValue={selectedRecord.organic_matter}
                        required
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase">
                        {tx("Moisture Content (%)")}
                      </label>
                      <input
                        name="moisture"
                        type="number"
                        step="0.1"
                        defaultValue={selectedRecord.moisture}
                        required
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700 shadow-sm"
                  >
                    {tx("Save Changes & Re-evaluate")}
                  </button>
                </form>
              ) : (
                /* Report View Mode */
                <div className="space-y-6">
                  {/* Health Index Hero Card */}
                  {advisory && (
                    <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 p-6 text-white shadow-md">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                            {tx("Soil Health Index (SHI)")}
                          </span>
                          <div className="mt-1 flex items-baseline gap-2">
                            <span className="text-4xl font-extrabold">
                              {advisory.overall_shi}
                            </span>
                            <span className="text-slate-400 text-sm">/ 100</span>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${
                            advisory.rating_color === "emerald"
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : advisory.rating_color === "teal"
                              ? "bg-teal-500/20 text-teal-300 border border-teal-500/30"
                              : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          }`}
                        >
                          {translateTerm(advisory.rating)}
                        </span>
                      </div>
                    </div>
                  )}

                  {(fullAssessment?.ml_soil_fertility?.available ||
                    fullAssessment?.cnn_soil_classification?.available) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {fullAssessment?.ml_soil_fertility?.available && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                            {tx("ML Soil Fertility Grade")} ({fullAssessment.ml_soil_fertility.algorithm})
                          </span>
                          <p className="mt-1 text-sm font-extrabold text-slate-900">
                            {translateTerm(fullAssessment.ml_soil_fertility.prediction)} (
                            {Math.round((fullAssessment.ml_soil_fertility.confidence || 0) * 100)}%)
                          </p>
                        </div>
                      )}
                      {fullAssessment?.cnn_soil_classification?.available && (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-xs">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block">
                            {tx("PyTorch CNN Physical Soil Grading")} ({fullAssessment.cnn_soil_classification.backbone})
                          </span>
                          <p className="mt-1 text-sm font-extrabold text-slate-900">
                            {translateTerm(fullAssessment.cnn_soil_classification.prediction)} (
                            {Math.round((fullAssessment.cnn_soil_classification.confidence || 0) * 100)}%)
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Nutrients Breakdown Grid */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                      {tx("Recorded Parameters & Diagnostic Feedback")}
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-3">
                      {[
                        {
                          label: "pH",
                          val: selectedRecord.ph,
                          desc: translateTerm(advisory?.parameters.ph.status),
                        },
                        {
                          label: tx("Nitrogen (N)"),
                          val: `${selectedRecord.nitrogen} mg/kg`,
                          desc: translateTerm(advisory?.parameters.nitrogen.status),
                        },
                        {
                          label: tx("Phosphorus (P)"),
                          val: `${selectedRecord.phosphorus} mg/kg`,
                          desc: translateTerm(advisory?.parameters.phosphorus.status),
                        },
                        {
                          label: tx("Potassium (K)"),
                          val: `${selectedRecord.potassium} mg/kg`,
                          desc: translateTerm(advisory?.parameters.potassium.status),
                        },
                        {
                          label: tx("Organic Matter"),
                          val: `${selectedRecord.organic_matter}%`,
                          desc: translateTerm(advisory?.parameters.organic_matter.status),
                        },
                        {
                          label: tx("Moisture"),
                          val: `${selectedRecord.moisture}%`,
                          desc: translateTerm(advisory?.parameters.moisture.status),
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5"
                        >
                          <span className="text-[11px] font-semibold text-slate-400 block">
                            {item.label}
                          </span>
                          <span className="text-base font-extrabold text-slate-900 block mt-0.5">
                            {item.val}
                          </span>
                          <span className="text-xs font-medium text-emerald-700 mt-1 block">
                            {item.desc}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Top Crops Recommendation */}
                  {advisory && advisory.crops.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                        {tx("AI Recommended Crops")}
                      </h4>
                      <div className="space-y-3">
                        {advisory.crops.slice(0, 4).map((crop) => (
                          <div
                            key={crop.id}
                            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-extrabold text-slate-900 text-sm">
                                {crop.name}{" "}
                                <span className="text-xs font-normal text-slate-500">
                                  ({crop.category})
                                </span>
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                  crop.suitability_score >= 80
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-teal-100 text-teal-800"
                                }`}
                              >
                                {crop.suitability_score}% Match
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              {crop.description}
                            </p>
                            <p className="mt-2 text-xs font-medium text-emerald-800 bg-emerald-50/60 p-2 rounded-lg border border-emerald-100">
                              <span className="font-bold">{tx("Fertilizer Plan")}: </span>
                              {crop.fertilizer_plan}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export default function RecordsPage() {
  const { tx } = useI18n();
  return (
    <Suspense
      fallback={
        <DashboardLayout>
          <div className="py-24 text-center">
            <RefreshCw size={28} className="mx-auto text-emerald-600 animate-spin" />
            <p className="mt-3 text-sm font-semibold text-slate-600">
              {tx("Fetching soil records...")}
            </p>
          </div>
        </DashboardLayout>
      }
    >
      <RecordsContent />
    </Suspense>
  );
}
