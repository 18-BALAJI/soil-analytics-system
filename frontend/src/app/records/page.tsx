"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  Filter,
  FlaskConical,
  Layers,
  Search,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ChartCard from "../components/ChartCard";
import ConfirmationDialog from "../components/ConfirmationDialog";
import DashboardLayout from "../components/DashboardLayout";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import LoadingSkeleton from "../components/LoadingSkeleton";
import MetricCard from "../components/MetricCard";
import PageHeader from "../components/PageHeader";
import SoilReportView from "../components/SoilReportView";
import StatusBadge, { toneFromStatus } from "../components/StatusBadge";
import Toast, { ToastTone } from "../components/Toast";
import {
  FullAssessmentResult,
  MlPredictionResponse,
  SoilAdvisory,
  SoilRecord,
  SoilTrendReport,
  assessmentsApi,
  mlApi,
  soilRecordsApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";
import { playLocalizedAdvisory, stopLocalizedAdvisory } from "../lib/speech";
import { useTheme } from "../lib/theme";

function formatShortDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function phLabel(ph: number): { label: string; tone: "optimal" | "warning" | "deficient"; borderClass: string } {
  if (ph >= 6.0 && ph <= 7.5) {
    return { label: "Optimal", tone: "optimal", borderClass: "border-l-4 border-l-[#25A56A]" };
  }
  if (ph < 5.0 || ph > 8.5) {
    return { label: "Needs Action", tone: "deficient", borderClass: "border-l-4 border-l-[#D96B6B]" };
  }
  return {
    label: ph < 6.0 ? "Acidic" : "Alkaline",
    tone: "warning",
    borderClass: "border-l-4 border-l-[#D99B38]",
  };
}

type SortOption = "newest" | "oldest" | "ph_asc" | "ph_desc" | "nitrogen_desc";
type PhFilter = "all" | "acidic" | "optimal" | "alkaline";
type DateRangeFilter = "all" | "7d" | "30d" | "90d";

const PAGE_SIZE = 10;

export default function RecordsPage() {
  const { lang, tx, txf } = useI18n();
  const { theme } = useTheme();
  const isLight = theme === "light";
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [records, setRecords] = useState<SoilRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState("");
  const [fieldFilter, setFieldFilter] = useState("all");
  const [phFilter, setPhFilter] = useState<PhFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Field comparison trends
  const [fieldTrends, setFieldTrends] = useState<SoilTrendReport | null>(null);
  const [loadingTrends, setLoadingTrends] = useState(false);

  // Report modal & score cache
  const [selectedRecord, setSelectedRecord] = useState<SoilRecord | null>(null);
  const [scoreCache, setScoreCache] = useState<Record<number, { shi: number; rating: string }>>({});
  const [reportLoading, setReportLoading] = useState(false);
  const [reportAdvisory, setReportAdvisory] = useState<SoilAdvisory | null>(null);
  const [reportMl, setReportMl] = useState<MlPredictionResponse | null>(null);
  const [reportFull, setReportFull] = useState<FullAssessmentResult | null>(null);

  // Voice playback inside report
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [spokenScript, setSpokenScript] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      stopLocalizedAdvisory(audioRef);
    };
  }, []);

  // Edit record modal
  const [editingRecord, setEditingRecord] = useState<SoilRecord | null>(null);
  const [editFieldName, setEditFieldName] = useState("");
  const [editNitrogen, setEditNitrogen] = useState("");
  const [editPhosphorus, setEditPhosphorus] = useState("");
  const [editPotassium, setEditPotassium] = useState("");
  const [editPh, setEditPh] = useState("");
  const [editOm, setEditOm] = useState("");
  const [editMoisture, setEditMoisture] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<SoilRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMounted(true);
      setNowMs(Date.now());
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const fetchRecords = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const data = await soilRecordsApi.list();
      setRecords(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx("Could not load your past soil reports.", { hi: "पिछली मृदा रिपोर्ट लोड नहीं हो सकी।" }),
      );
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchRecords(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchRecords]);

  const distinctFields = useMemo(() => {
    const counts = new Map<string, number>();
    records.forEach((r) => {
      const name = (r.farm_field || "").trim();
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [records]);

  const comparableFieldNames = useMemo(
    () => distinctFields.filter(([, count]) => count >= 2).map(([name]) => name),
    [distinctFields],
  );

  const activeComparisonField = useMemo(() => {
    if (fieldFilter !== "all" && comparableFieldNames.includes(fieldFilter)) return fieldFilter;
    if (comparableFieldNames.length === 1) return comparableFieldNames[0];
    return null;
  }, [fieldFilter, comparableFieldNames]);

  useEffect(() => {
    if (!activeComparisonField) return;
    let active = true;
    soilRecordsApi
      .trends(activeComparisonField)
      .then((res) => {
        if (active) setFieldTrends(res);
      })
      .catch(() => {
        if (active) setFieldTrends(null);
      })
      .finally(() => {
        if (active) setLoadingTrends(false);
      });
    return () => {
      active = false;
    };
  }, [activeComparisonField]);

  const activeFieldTrends = activeComparisonField ? fieldTrends : null;

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cutoffMs =
      nowMs === null
        ? null
        : dateFilter === "7d"
          ? nowMs - 7 * 86400 * 1000
          : dateFilter === "30d"
            ? nowMs - 30 * 86400 * 1000
            : dateFilter === "90d"
              ? nowMs - 90 * 86400 * 1000
              : null;

    const list = records.filter((rec) => {
      if (q) {
        const matchesCode = rec.sample_code.toLowerCase().includes(q);
        const matchesField = (rec.farm_field || "").toLowerCase().includes(q);
        if (!matchesCode && !matchesField) return false;
      }
      if (fieldFilter !== "all" && (rec.farm_field || "").trim() !== fieldFilter) return false;
      if (phFilter === "acidic" && rec.ph >= 6.0) return false;
      if (phFilter === "optimal" && (rec.ph < 6.0 || rec.ph > 7.5)) return false;
      if (phFilter === "alkaline" && rec.ph <= 7.5) return false;
      if (cutoffMs !== null) {
        const t = new Date(rec.created_at).getTime();
        if (!Number.isFinite(t) || t < cutoffMs) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "oldest") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      if (sortBy === "ph_asc") return a.ph - b.ph;
      if (sortBy === "ph_desc") return b.ph - a.ph;
      if (sortBy === "nitrogen_desc") return b.nitrogen - a.nitrogen;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    return sorted;
  }, [records, searchQuery, fieldFilter, phFilter, dateFilter, sortBy, nowMs]);

  const paginatedRecords = useMemo(
    () => filteredRecords.slice(0, visibleCount),
    [filteredRecords, visibleCount],
  );

  const avgPh = useMemo(() => {
    if (!records.length) return "—";
    const total = records.reduce((sum, r) => sum + r.ph, 0);
    return (total / records.length).toFixed(2);
  }, [records]);

  const openReport = async (rec: SoilRecord) => {
    setSelectedRecord(rec);
    setReportLoading(true);
    setReportAdvisory(null);
    setReportMl(null);
    setReportFull(null);
    setSpeaking(false);
    setVoiceNote("");
    try {
      const [advRes, mlRes, fullRes] = await Promise.all([
        soilRecordsApi.advisory(rec.id),
        mlApi
          .predictNutrientDeficiency({
            nitrogen: rec.nitrogen,
            phosphorus: rec.phosphorus,
            potassium: rec.potassium,
            ph: rec.ph,
            organic_matter: rec.organic_matter,
            moisture: rec.moisture,
          })
          .catch(() => null),
        assessmentsApi.get(rec.id).catch(() => null),
      ]);
      setReportAdvisory(advRes);
      setReportMl(mlRes);
      setReportFull(fullRes);
      setScoreCache((prev) => ({
        ...prev,
        [rec.id]: { shi: advRes.overall_shi, rating: advRes.rating },
      }));
    } catch {
      setToast({
        message: tx("Unable to open this soil report right now.", { hi: "अभी यह रिपोर्ट खुल नहीं सकी।" }),
        tone: "error",
      });
      setSelectedRecord(null);
    } finally {
      setReportLoading(false);
    }
  };

  const handleToggleSpeak = async () => {
    if (!selectedRecord) return;
    if (speaking) {
      stopLocalizedAdvisory(audioRef);
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    setVoiceNote("");
    try {
      const result = await playLocalizedAdvisory({
        measurements: {
          nitrogen: selectedRecord.nitrogen,
          phosphorus: selectedRecord.phosphorus,
          potassium: selectedRecord.potassium,
          ph: selectedRecord.ph,
          organic_matter: selectedRecord.organic_matter,
          moisture: selectedRecord.moisture,
        },
        language: lang,
        audioRef,
        onEnd: () => setSpeaking(false),
      });
      setSpokenScript(result.text);
      setVoiceNote(tx(result.noteKey));
    } catch {
      setSpeaking(false);
      setToast({ message: tx("Voice playback unavailable.", { hi: "आवाज़ उपलब्ध नहीं है।" }), tone: "info" });
    }
  };

  const openEditModal = (rec: SoilRecord) => {
    setEditingRecord(rec);
    setEditFieldName(rec.farm_field || "");
    setEditNitrogen(String(rec.nitrogen));
    setEditPhosphorus(String(rec.phosphorus));
    setEditPotassium(String(rec.potassium));
    setEditPh(String(rec.ph));
    setEditOm(String(rec.organic_matter));
    setEditMoisture(String(rec.moisture));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    setSavingEdit(true);
    try {
      const updated = await soilRecordsApi.update(editingRecord.id, {
        farm_field: editFieldName.trim() || null,
        nitrogen: Number(editNitrogen),
        phosphorus: Number(editPhosphorus),
        potassium: Number(editPotassium),
        ph: Number(editPh),
        organic_matter: Number(editOm),
        moisture: Number(editMoisture),
      });
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setScoreCache((prev) => {
        const next = { ...prev };
        delete next[updated.id];
        return next;
      });
      setEditingRecord(null);
      setToast({
        message: tx("Report updated successfully.", { hi: "रिपोर्ट अपडेट हो गई।" }),
        tone: "success",
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : tx("Update failed.", { hi: "अपडेट विफल हुआ।" }),
        tone: "error",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await soilRecordsApi.remove(deleteTarget.id);
      setRecords((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      if (selectedRecord?.id === deleteTarget.id) setSelectedRecord(null);
      setDeleteTarget(null);
      setToast({
        message: tx("Report removed from history.", { hi: "रिपोर्ट हटाई गई।" }),
        tone: "success",
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : tx("Failed to remove report.", { hi: "हटाने में समस्या।" }),
        tone: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout title={tx("Past Reports", { hi: "पिछली रिपोर्ट", kn: "ಹಿಂದಿನ ವರದಿಗಳು", ta: "கடந்த அறிக்கைகள்" })}>
      <div className="space-y-6">
        <PageHeader
          eyebrow={tx("Farm History", { hi: "खेत इतिहास" })}
          title={tx("Past Soil Reports", { hi: "पिछली मृदा रिपोर्ट" })}
          subtitle={tx("Review saved field checks, compare season trends, and download PDF reports.", {
            hi: "सहेजे गए खेत परीक्षण देखें, मौसमी बदलाव तुलना करें और PDF डाउनलोड करें।",
          })}
          actions={
            <>
              <a
                href={soilRecordsApi.exportCsvUrl()}
                className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-[#E8EEE8] text-xs sm:text-sm font-semibold"
              >
                <Download className="w-4 h-4 text-[#C5A66A]" />
                <span>{tx("Export CSV", { hi: "CSV डाउनलोड" })}</span>
              </a>
              <Link
                href="/analysis"
                className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs sm:text-sm font-semibold"
              >
                <FlaskConical className="w-4 h-4 text-[#C5A66A]" />
                <span>{tx("New Soil Check", { hi: "नई मृदा जांच" })}</span>
              </Link>
            </>
          }
        />

        {error && <ErrorState message={error} onRetry={() => void fetchRecords()} />}

        {loading ? (
          <LoadingSkeleton variant="cards" />
        ) : records.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="w-7 h-7" />}
            title={tx("No past soil reports yet", { hi: "अभी कोई पिछली रिपोर्ट नहीं है" })}
            description={tx("Complete a soil check to start building your farm's historical report archive.", {
              hi: "अपने खेत का इतिहास बनाने के लिए पहली मृदा जांच पूरी करें।",
            })}
            actionLabel={tx("Check My Soil", { hi: "मृदा जांच शुरू करें" })}
            actionHref="/analysis"
          />
        ) : (
          <div className="space-y-6">
            {/* Summary Metrics */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                label={tx("Saved Reports", { hi: "कुल रिपोर्ट" })}
                value={records.length}
                unit={tx("tests", { hi: "परीक्षण" })}
                accent="forest"
                icon={<ClipboardList className="w-4 h-4" />}
              />
              <MetricCard
                label={tx("Tracked Fields", { hi: "खेत क्षेत्र" })}
                value={distinctFields.length}
                unit={tx("fields", { hi: "खेत" })}
                icon={<Layers className="w-4 h-4" />}
              />
              <MetricCard
                label={tx("Average Soil pH", { hi: "औसत मृदा pH" })}
                value={avgPh}
                unit="pH"
                icon={<TrendingUp className="w-4 h-4" />}
              />
              <MetricCard
                compactValue
                accent="gold"
                label={tx("Latest Sample", { hi: "नवीनतम नमूना" })}
                value={records[0]?.sample_code || "—"}
                subtext={formatShortDate(records[0]?.created_at)}
                icon={<Calendar className="w-4 h-4" />}
              />
            </section>

            {/* Filters & Sorting */}
            <section className="ss-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
                <Filter className="w-3.5 h-3.5" />
                <span>{tx("Search & Filter Reports", { hi: "रिपोर्ट खोजें और फ़िल्टर करें" })}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="relative lg:col-span-2">
                  <Search className="w-4 h-4 text-[#7D8C82] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setVisibleCount(PAGE_SIZE);
                    }}
                    placeholder={tx("Search by Sample ID or Field Name...", { hi: "नमूना आईडी या खेत नाम खोजें..." })}
                    className="ss-input pl-9"
                  />
                </div>

                <select
                  aria-label="Filter by farm field"
                  value={fieldFilter}
                  onChange={(e) => {
                    setFieldFilter(e.target.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className="ss-input"
                >
                  <option value="all">{tx("All Fields", { hi: "सभी खेत" })}</option>
                  {distinctFields.map(([name, count]) => (
                    <option key={name} value={name}>
                      {name} ({count})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by soil pH"
                  value={phFilter}
                  onChange={(e) => {
                    setPhFilter(e.target.value as PhFilter);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className="ss-input"
                >
                  <option value="all">{tx("All pH Levels", { hi: "सभी pH स्तर" })}</option>
                  <option value="acidic">{tx("Acidic (< 6.0 pH)", { hi: "अम्लीय (< 6.0)" })}</option>
                  <option value="optimal">{tx("Optimal (6.0–7.5 pH)", { hi: "उपयुक्त (6.0–7.5)" })}</option>
                  <option value="alkaline">{tx("Alkaline (> 7.5 pH)", { hi: "क्षारीय (> 7.5)" })}</option>
                </select>

                <div className="flex gap-2">
                  <select
                    aria-label="Filter by date"
                    value={dateFilter}
                    onChange={(e) => {
                      setDateFilter(e.target.value as DateRangeFilter);
                      setVisibleCount(PAGE_SIZE);
                    }}
                    className="ss-input"
                  >
                    <option value="all">{tx("Any Date", { hi: "सभी तिथियाँ" })}</option>
                    <option value="7d">{tx("Last 7 days", { hi: "पिछले 7 दिन" })}</option>
                    <option value="30d">{tx("Last 30 days", { hi: "पिछले 30 दिन" })}</option>
                    <option value="90d">{tx("Last 90 days", { hi: "पिछले 90 दिन" })}</option>
                  </select>
                  <select
                    aria-label="Sort reports"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="ss-input"
                  >
                    <option value="newest">{tx("Newest", { hi: "नवीनतम" })}</option>
                    <option value="oldest">{tx("Oldest", { hi: "पुराने" })}</option>
                    <option value="ph_asc">{tx("pH Low→High", { hi: "pH कम→अधिक" })}</option>
                    <option value="ph_desc">{tx("pH High→Low", { hi: "pH अधिक→कम" })}</option>
                    <option value="nitrogen_desc">{tx("Highest N", { hi: "अधिकतम N" })}</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Same-Field Historical Comparison Chart */}
            {activeComparisonField && activeFieldTrends && activeFieldTrends.sample_count >= 2 && (
              <ChartCard
                title={txf("Field History · {field}", { field: activeComparisonField })}
                subtitle={txf("Comparing {count} tests over time.", {
                  count: activeFieldTrends.sample_count,
                })}
                scopeTag={loadingTrends ? tx("Refresh") : txf("{count} checks", { count: activeFieldTrends.sample_count })}
              >
                {mounted ? (
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={activeFieldTrends.series.map((s) => ({
                          sample: s.sample_code,
                          nitrogen: s.nitrogen,
                          phosphorus: s.phosphorus,
                          potassium: s.potassium,
                        }))}
                        margin={{ top: 10, right: 12, left: 0, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={isLight ? "#D5E0D8" : "#223026"} />
                        <XAxis dataKey="sample" tick={{ fill: isLight ? "#52665B" : "#9BA99F", fontSize: 11 }} axisLine={{ stroke: isLight ? "#BACBC0" : "#29372D" }} />
                        <YAxis unit=" mg/kg" tick={{ fill: isLight ? "#52665B" : "#9BA99F", fontSize: 11 }} axisLine={{ stroke: isLight ? "#BACBC0" : "#29372D" }} width={72} />
                        <Tooltip
                          contentStyle={
                            isLight
                              ? {
                                  backgroundColor: "#FFFFFF",
                                  borderRadius: "10px",
                                  border: "1px solid #D5E0D8",
                                  color: "#132119",
                                  fontSize: "12px",
                                }
                              : {
                                  backgroundColor: "#111B15",
                                  borderRadius: "10px",
                                  border: "1px solid #29372D",
                                  color: "#E8EEE8",
                                  fontSize: "12px",
                                }
                          }
                          itemStyle={{ color: isLight ? "#132119" : "#E8EEE8" }}
                          labelStyle={{ color: isLight ? "#8D651C" : "#C5A66A", fontWeight: 600 }}
                        />
                        <Legend wrapperStyle={{ fontSize: "12px", color: isLight ? "#52665B" : "#9BA99F" }} />
                        <Line type="monotone" dataKey="nitrogen" name="Nitrogen (mg/kg)" stroke="#25A56A" strokeWidth={2.5} />
                        <Line type="monotone" dataKey="phosphorus" name="Phosphorus (mg/kg)" stroke="#C5A66A" strokeWidth={2} />
                        <Line type="monotone" dataKey="potassium" name="Potassium (mg/kg)" stroke="#6BD49E" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : null}
              </ChartCard>
            )}

            {/* Color-Coded Report Cards */}
            {filteredRecords.length === 0 ? (
              <div className="ss-card p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[#E8EEE8]">
                  {tx("No reports match your current filters", { hi: "आपके फ़िल्टर से कोई रिपोर्ट नहीं मिली" })}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setFieldFilter("all");
                    setPhFilter("all");
                    setDateFilter("all");
                  }}
                  className="text-xs font-semibold text-[#C5A66A] hover:underline"
                >
                  {tx("Clear all filters", { hi: "सभी फ़िल्टर हटाएं" })}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-xs text-[#9BA99F] tabular-nums">
                  {txf("Showing {shown} of {total} reports", {
                    shown: paginatedRecords.length,
                    total: filteredRecords.length,
                  })}
                </div>

                <div className="space-y-3">
                  {paginatedRecords.map((rec) => {
                    const phBadge = phLabel(rec.ph);
                    const cached = scoreCache[rec.id];
                    return (
                      <article
                        key={rec.id}
                        className={`ss-card ss-card-interactive ${phBadge.borderClass} p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4`}
                      >
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              title={rec.sample_code}
                              className="font-mono text-sm font-semibold text-[#C5A66A] tabular-nums truncate max-w-[220px]"
                            >
                              {rec.sample_code}
                            </span>
                            {rec.farm_field && (
                              <span className="text-xs font-semibold text-[#E8EEE8] bg-[#17241C] px-2.5 py-0.5 rounded-full border border-[#29372D]">
                                {rec.farm_field}
                              </span>
                            )}
                            <StatusBadge label={`pH ${rec.ph} · ${phBadge.label}`} tone={phBadge.tone} />
                            {cached && (
                              <StatusBadge
                                label={`Score ${Math.round(cached.shi)}/100 · ${cached.rating}`}
                                tone={toneFromStatus(cached.rating)}
                              />
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#9BA99F] tabular-nums">
                            <span><strong className="text-[#E8EEE8]">N:</strong> {rec.nitrogen} mg/kg</span>
                            <span><strong className="text-[#E8EEE8]">P:</strong> {rec.phosphorus} mg/kg</span>
                            <span><strong className="text-[#E8EEE8]">K:</strong> {rec.potassium} mg/kg</span>
                            <span><strong className="text-[#E8EEE8]">OM:</strong> {rec.organic_matter}%</span>
                            <span><strong className="text-[#E8EEE8]">Moisture:</strong> {rec.moisture}%</span>
                            <span><strong className="text-[#E8EEE8]">Date:</strong> {formatShortDate(rec.created_at)}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void openReport(rec)}
                            title={tx("View Full Soil Plan", { hi: "पूरी रिपोर्ट देखें" })}
                            className="ss-btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs font-semibold"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#C5A66A]" />
                            <span>{tx("View Plan", { hi: "रिपोर्ट देखें" })}</span>
                          </button>
                          <a
                            href={soilRecordsApi.reportPdfUrl(rec.id)}
                            title={tx("Download PDF Report", { hi: "PDF डाउनलोड करें" })}
                            aria-label={`Download PDF report for ${rec.sample_code}`}
                            className="ss-btn-tactile inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-[#E8EEE8] text-xs font-semibold"
                          >
                            <Download className="w-3.5 h-3.5 text-[#25A56A]" />
                            <span>PDF</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            title={tx("Edit Lab Values", { hi: "मान संपादित करें" })}
                            aria-label={`Edit ${rec.sample_code}`}
                            className="p-2 rounded-lg bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-[#C7D4C9] hover:text-[#E8EEE8] transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rec)}
                            title={tx("Delete Report", { hi: "रिपोर्ट हटाएं" })}
                            aria-label={`Delete ${rec.sample_code}`}
                            className="p-2 rounded-lg bg-[#17241C] hover:bg-[#2D1416] border border-[#29372D] hover:border-[#5B272A] text-[#E58A8A] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {visibleCount < filteredRecords.length && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      className="px-5 py-2.5 rounded-xl bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-xs font-semibold text-[#C5A66A] transition-colors"
                    >
                      {txf("Show More ({count} remaining)", {
                        count: filteredRecords.length - visibleCount,
                      })}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Full Soil Report Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-[#050806]/82 backdrop-blur-sm overflow-y-auto p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Soil Report ${selectedRecord.sample_code}`}
        >
          <div className="max-w-5xl mx-auto bg-[#090E0B] rounded-2xl border border-[#29372D] shadow-2xl p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-[#29372D] pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">SoilSense AI Report</p>
                <h2 className="text-lg font-semibold text-[#E8EEE8] tabular-nums">{selectedRecord.sample_code}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopLocalizedAdvisory(audioRef);
                  setSpeaking(false);
                  setSpokenScript("");
                  setVoiceNote("");
                  setSelectedRecord(null);
                }}
                aria-label="Close report"
                className="w-9 h-9 rounded-lg bg-[#17241C] border border-[#29372D] flex items-center justify-center text-[#E8EEE8] hover:bg-[#1E2E24]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reportLoading || !reportAdvisory ? (
              <LoadingSkeleton variant="form" />
            ) : (
              <SoilReportView
                recordId={selectedRecord.id}
                sampleCode={selectedRecord.sample_code}
                farmField={selectedRecord.farm_field}
                advisory={reportAdvisory}
                mlPrediction={reportMl}
                fullAssessment={reportFull}
                measurements={{
                  nitrogen: selectedRecord.nitrogen,
                  phosphorus: selectedRecord.phosphorus,
                  potassium: selectedRecord.potassium,
                  ph: selectedRecord.ph,
                  organic_matter: selectedRecord.organic_matter,
                  moisture: selectedRecord.moisture,
                }}
                speaking={speaking}
                voiceNote={voiceNote}
                spokenScript={spokenScript}
                onToggleSpeak={() => void handleToggleSpeak()}
              />
            )}
          </div>
        </div>
      )}

      {/* Edit Record Modal */}
      {editingRecord && (
        <div
          className="fixed inset-0 z-50 bg-[#050806]/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${editingRecord.sample_code}`}
        >
          <form onSubmit={(e) => void handleSaveEdit(e)} className="ss-card max-w-lg w-full p-6 space-y-4 border-[#36493B]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#E8EEE8] tabular-nums">
                {txf("Edit {code}", { code: editingRecord.sample_code })}
              </h3>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="w-8 h-8 rounded-lg hover:bg-[#17241C] flex items-center justify-center text-[#9BA99F] hover:text-[#E8EEE8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Field Name</label>
              <input
                type="text"
                value={editFieldName}
                onChange={(e) => setEditFieldName(e.target.value)}
                className="ss-input"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">N (mg/kg)</label>
                <input type="number" step="0.1" min={0} max={2000} required value={editNitrogen} onChange={(e) => setEditNitrogen(e.target.value)} className="ss-input tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">P (mg/kg)</label>
                <input type="number" step="0.1" min={0} max={2000} required value={editPhosphorus} onChange={(e) => setEditPhosphorus(e.target.value)} className="ss-input tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">K (mg/kg)</label>
                <input type="number" step="0.1" min={0} max={2000} required value={editPotassium} onChange={(e) => setEditPotassium(e.target.value)} className="ss-input tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Soil pH</label>
                <input type="number" step="0.1" min={0} max={14} required value={editPh} onChange={(e) => setEditPh(e.target.value)} className="ss-input tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">OM (%)</label>
                <input type="number" step="0.1" min={0} max={100} required value={editOm} onChange={(e) => setEditOm(e.target.value)} className="ss-input tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Moisture (%)</label>
                <input type="number" step="0.1" min={0} max={100} required value={editMoisture} onChange={(e) => setEditMoisture(e.target.value)} className="ss-input tabular-nums" />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="px-4 py-2 rounded-lg bg-[#17241C] border border-[#29372D] text-xs font-semibold text-[#E8EEE8]"
              >
                {tx("Cancel", { hi: "रद्द करें" })}
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="ss-btn-tactile px-4 py-2 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs font-semibold disabled:opacity-60"
              >
                {savingEdit ? tx("Saving...", { hi: "सहेज रहा है..." }) : tx("Save Changes", { hi: "परिवर्तन सहेजें" })}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={tx("Delete Soil Report?", { hi: "मृदा रिपोर्ट हटाएं?" })}
        description={
          deleteTarget
            ? txf("This will permanently remove sample {code} from your history.", {
                code: deleteTarget.sample_code,
              })
            : ""
        }
        confirmLabel={tx("Delete Report", { hi: "रिपोर्ट हटाएं" })}
        cancelLabel={tx("Cancel", { hi: "रद्द करें" })}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={() => setToast(null)} />
    </DashboardLayout>
  );
}
