"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  ClipboardList,
  FlaskConical,
  Image as ImageIcon,
  Layers,
  Sprout,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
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
import CropRecommendationCard from "../components/CropRecommendationCard";
import DashboardLayout from "../components/DashboardLayout";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import LoadingSkeleton from "../components/LoadingSkeleton";
import MetricCard from "../components/MetricCard";
import NutrientIndicator from "../components/NutrientIndicator";
import PageHeader from "../components/PageHeader";
import SoilHealthGauge from "../components/SoilHealthGauge";
import StatusBadge, { toneFromStatus } from "../components/StatusBadge";
import {
  AuthUser,
  SoilAdvisory,
  SoilField,
  SoilImage,
  SoilRecord,
  SoilSummary,
  SoilTrendReport,
  authApi,
  fieldsApi,
  soilImagesApi,
  soilRecordsApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";
import { playLocalizedAdvisory, stopLocalizedAdvisory } from "../lib/speech";
import { useTheme } from "../lib/theme";

function formatShortDate(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function DashboardPage() {
  const { lang, tx, txf, translateTerm } = useI18n();
  const { theme } = useTheme();
  const isLight = theme === "light";
  const chartGridStroke = isLight ? "#D5E0D8" : "#223026";
  const chartAxisStroke = isLight ? "#BACBC0" : "#29372D";
  const chartTickColor = isLight ? "#52665B" : "#9BA99F";
  const chartTooltipStyle = isLight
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
      };
  const chartTooltipItemColor = isLight ? "#132119" : "#E8EEE8";
  const chartTooltipLabelColor = isLight ? "#8D651C" : "#C5A66A";
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [mounted, setMounted] = useState(false);
  const [greeting, setGreeting] = useState("Welcome back");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [summary, setSummary] = useState<SoilSummary | null>(null);
  const [avgAdvisory, setAvgAdvisory] = useState<SoilAdvisory | null>(null);
  const [latestAdvisory, setLatestAdvisory] = useState<SoilAdvisory | null>(null);
  const [trends, setTrends] = useState<SoilTrendReport | null>(null);
  const [images, setImages] = useState<SoilImage[]>([]);
  const [fields, setFields] = useState<SoilField[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [spokenScript, setSpokenScript] = useState("");

  useEffect(() => {
    return () => {
      stopLocalizedAdvisory(audioRef);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMounted(true);
      const hour = new Date().getHours();
      if (hour < 12) setGreeting("Good morning");
      else if (hour < 17) setGreeting("Good afternoon");
      else setGreeting("Good evening");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const loadDashboard = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const [meRes, summaryRes, trendsRes, imagesRes, fieldsRes] = await Promise.all([
        authApi.me().catch(() => null),
        soilRecordsApi.summary(),
        soilRecordsApi.trends().catch(() => null),
        soilImagesApi.list().catch(() => []),
        fieldsApi.list().catch(() => []),
      ]);

      setUser(meRes);
      setSummary(summaryRes);
      setTrends(trendsRes);
      setImages(imagesRes);
      setFields(fieldsRes);

      const latest = summaryRes.recent?.[0] ?? null;
      if (latest) {
        const [latestAdvRes, avgAdvRes] = await Promise.all([
          soilRecordsApi.advisory(latest.id).catch(() => null),
          summaryRes.average_ph !== null &&
          summaryRes.average_nitrogen !== null &&
          summaryRes.average_phosphorus !== null &&
          summaryRes.average_potassium !== null &&
          summaryRes.average_organic_matter !== null &&
          summaryRes.average_moisture !== null
            ? soilRecordsApi
                .evaluate({
                  sample_code: "FIELD-MEAN",
                  nitrogen: summaryRes.average_nitrogen,
                  phosphorus: summaryRes.average_phosphorus,
                  potassium: summaryRes.average_potassium,
                  ph: summaryRes.average_ph,
                  organic_matter: summaryRes.average_organic_matter,
                  moisture: summaryRes.average_moisture,
                })
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        setLatestAdvisory(latestAdvRes);
        setAvgAdvisory(avgAdvRes);
      } else {
        setLatestAdvisory(null);
        setAvgAdvisory(null);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx("Unable to load your farm dashboard right now.", {
              hi: "अभी डैशबोर्ड लोड नहीं हो सका।",
            }),
      );
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadDashboard(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  const latestRecord: SoilRecord | null = summary?.recent?.[0] ?? null;

  const trackedFieldCount = useMemo(() => {
    const names = new Set<string>();
    fields.forEach((f) => {
      if (f.field_name?.trim()) names.add(f.field_name.trim().toLowerCase());
    });
    summary?.recent?.forEach((r) => {
      if (r.farm_field?.trim()) names.add(r.farm_field.trim().toLowerCase());
    });
    trends?.series?.forEach((s) => {
      if (s.farm_field?.trim()) names.add(s.farm_field.trim().toLowerCase());
    });
    return names.size;
  }, [fields, summary, trends]);

  const topCrops = useMemo(() => (latestAdvisory?.crops || []).slice(0, 3), [latestAdvisory]);

  const heroTakeaway = useMemo(() => {
    if (!latestAdvisory) {
      return tx("Your farm soil records are ready to review.", { hi: "आपके खेत के मृदा रिकॉर्ड देखने के लिए तैयार हैं।" });
    }
    const cropNames = topCrops
      .map((c) => translateTerm(c.name).split(" (")[0])
      .slice(0, 3);
    const cropList = cropNames.length > 0 ? cropNames.join(", ") : tx("Best Crops for Your Soil");
    if (latestAdvisory.overall_shi >= 75) {
      return txf("Your soil is in great shape — well suited for {crops} this season.", {
        crops: cropList,
      });
    }
    if (latestAdvisory.overall_shi >= 50) {
      return txf("Your soil is fair — light fertilizer balance will boost yields for {crops}.", {
        crops: cropList,
      });
    }
    return tx("Your latest field sample needs care — review fertilizer steps below before sowing.");
  }, [latestAdvisory, topCrops, tx, txf, translateTerm]);

  const handleToggleDashboardSpeak = useCallback(async () => {
    if (!latestRecord) return;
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
          nitrogen: latestRecord.nitrogen,
          phosphorus: latestRecord.phosphorus,
          potassium: latestRecord.potassium,
          ph: latestRecord.ph,
          organic_matter: latestRecord.organic_matter,
          moisture: latestRecord.moisture,
        },
        language: lang,
        audioRef,
        onEnd: () => setSpeaking(false),
      });
      setSpokenScript(result.text);
      setVoiceNote(tx(result.noteKey));
    } catch {
      setSpeaking(false);
      setVoiceNote(tx("Voice playback could not start on this browser."));
    }
  }, [lang, latestRecord, speaking, tx]);

  const alertsAndActions = useMemo(() => {
    if (!latestAdvisory) return [];
    const list: Array<{ title: string; detail: string; tone: "warning" | "deficient" | "optimal" }> = [];
    const params = latestAdvisory.parameters;

    if (params.ph.level !== "optimal") {
      list.push({
        title: `${tx("Soil pH")} (${params.ph.value}) — ${translateTerm(params.ph.status)}`,
        detail: params.ph.advice,
        tone: params.ph.level === "critical" ? "deficient" : "warning",
      });
    }
    if (params.nitrogen.level !== "optimal") {
      list.push({
        title: `${tx("Nitrogen")} (${params.nitrogen.value} mg/kg) — ${translateTerm(params.nitrogen.status)}`,
        detail: params.nitrogen.advice,
        tone: params.nitrogen.level === "critical" ? "deficient" : "warning",
      });
    }
    if (params.phosphorus.level !== "optimal") {
      list.push({
        title: `${tx("Phosphorus")} (${params.phosphorus.value} mg/kg) — ${translateTerm(params.phosphorus.status)}`,
        detail: params.phosphorus.advice,
        tone: params.phosphorus.level === "critical" ? "deficient" : "warning",
      });
    }
    if (params.potassium.level !== "optimal") {
      list.push({
        title: `${tx("Potassium")} (${params.potassium.value} mg/kg) — ${translateTerm(params.potassium.status)}`,
        detail: params.potassium.advice,
        tone: params.potassium.level === "critical" ? "deficient" : "warning",
      });
    }
    if (list.length === 0) {
      list.push({
        title: tx("Healthy Soil Balance"),
        detail: tx("Key nutrients and pH fall inside ideal farming ranges."),
        tone: "optimal",
      });
    }
    return list.slice(0, 3);
  }, [latestAdvisory, tx, translateTerm]);

  const meanComparisonChartData = useMemo(() => {
    if (!summary || !summary.total_records) return [];
    return [
      {
        nutrient: tx("Nitrogen (N)"),
        average: Number((summary.average_nitrogen ?? 0).toFixed(1)),
        targetMidpoint: 130,
      },
      {
        nutrient: tx("Phosphorus (P)"),
        average: Number((summary.average_phosphorus ?? 0).toFixed(1)),
        targetMidpoint: 45,
      },
      {
        nutrient: tx("Potassium (K)"),
        average: Number((summary.average_potassium ?? 0).toFixed(1)),
        targetMidpoint: 90,
      },
    ];
  }, [summary, tx]);

  const historicalChartData = useMemo(() => {
    if (!trends?.series?.length) return [];
    return trends.series.slice(-10).map((point) => ({
      label: point.sample_code,
      ph: Number(point.ph.toFixed(2)),
      moisture: Number(point.moisture.toFixed(1)),
    }));
  }, [trends]);

  return (
    <DashboardLayout title={tx("Dashboard", { hi: "डैशबोर्ड", kn: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್", ta: "முகப்பு" })}>
      <div className="space-y-6">
        <PageHeader
          eyebrow="SoilSense AI · Field Intelligence"
          title={
            user?.full_name
              ? `${tx(greeting, { hi: "नमस्ते", kn: "ನಮಸ್ಕಾರ", ta: "வணக்கம்" })}, ${user.full_name.split(" ")[0]}`
              : tx("My Farm Overview", { hi: "मेरे खेत का विवरण" })
          }
          subtitle={tx("Simple soil health guidance, field averages, and crop choices at a glance.", {
            hi: "मिट्टी की सेहत, खेतों का औसत और फसल सुझाव एक नज़र में।",
          })}
          actions={
            <>
              <Link
                href="/analysis"
                className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs sm:text-sm font-semibold shadow-xs"
              >
                <FlaskConical className="w-4 h-4 text-[#C5A66A]" />
                <span>{tx("Check Soil", { hi: "मृदा जांच करें", kn: "ಮಣ್ಣು ಪರೀಕ್ಷಿಸಿ", ta: "மண் ஆய்வு" })}</span>
              </Link>
              <Link
                href="/analysis?tab=photo"
                className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-[#E8EEE8] text-xs sm:text-sm font-semibold"
              >
                <Camera className="w-4 h-4 text-[#25A56A]" />
                <span>{tx("Smart Photo Check", { hi: "फ़ोटो से जांचें" })}</span>
              </Link>
            </>
          }
        />

        {error && <ErrorState message={error} onRetry={() => void loadDashboard()} />}

        {loading ? (
          <LoadingSkeleton variant="dashboard" />
        ) : !summary || summary.total_records === 0 ? (
          <EmptyState
            icon={<Sprout className="w-7 h-7" />}
            title={tx("Start your first soil check", {
              hi: "अपनी पहली मृदा जांच शुरू करें",
              kn: "ನಿಮ್ಮ ಮೊದಲ ಮಣ್ಣು ಪರೀಕ್ಷೆಯನ್ನು ಪ್ರಾರಂಭಿಸಿ",
              ta: "உங்கள் முதல் மண் பரிசோதனையைத் தொடங்குங்கள்",
            })}
            description={tx(
              "Enter lab report values, paste a Soil Health Card, or take a field photo to see recommended fertilizer amounts and best crops.",
              {
                hi: "उर्वरक मात्रा और सर्वोत्तम फसलें देखने के लिए अपनी लैब रिपोर्ट के मान दर्ज करें, कार्ड पेस्ट करें या खेत की फ़ोटो लें।",
              },
            )}
            actionLabel={tx("Check My Soil", { hi: "मृदा जांच शुरू करें" })}
            actionHref="/analysis"
            secondaryLabel={tx("Try Photo Check", { hi: "फ़ोटो जांच आज़माएं" })}
            secondaryHref="/analysis?tab=photo"
          />
        ) : (
          <div className="space-y-6">
            {/* Editorial Executive Hero */}
            <section className="ss-hero-banner relative overflow-hidden rounded-2xl border border-[#29372D] bg-[#111B15] text-[#E8EEE8]">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-cover bg-center opacity-28"
                style={{ backgroundImage: "url('/visuals/hero-farmland.jpg')" }}
              />
              <div
                aria-hidden="true"
                className="ss-hero-overlay absolute inset-0 bg-gradient-to-r from-[#090E0B] via-[#111B15]/92 to-[#174B35]/78"
              />

              <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-3 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-3 py-1 rounded-full bg-[#17241C]/90 text-[#C5A66A] border border-[#C5A66A]/35 text-[11px] font-semibold">
                      {latestRecord?.farm_field || tx("Your Latest Soil Check", { hi: "नवीनतम मृदा जांच" })}
                    </span>
                    {latestRecord && (
                      <span className="text-xs text-[#9BA99F] font-mono tabular-nums">
                        {latestRecord.sample_code} · {formatShortDate(latestRecord.created_at)}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl lg:text-[28px] font-semibold tracking-tight leading-snug text-[#E8EEE8]">
                    {heroTakeaway}
                  </h2>
                </div>

                <div className="flex flex-wrap gap-2.5 shrink-0">
                  <Link
                    href="/analysis"
                    className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C5A66A] hover:bg-[#D2B67E] text-[#090E0B] text-xs font-bold"
                  >
                    <FlaskConical className="w-4 h-4" />
                    <span>{tx("New Soil Check", { hi: "नई जांच" })}</span>
                  </Link>
                  <Link
                    href="/records"
                    className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17241C]/90 hover:bg-[#1E2E24] text-[#E8EEE8] border border-[#29372D] text-xs font-semibold"
                  >
                    <ClipboardList className="w-4 h-4 text-[#9BA99F]" />
                    <span>{tx("Past Reports", { hi: "पिछली रिपोर्ट" })}</span>
                  </Link>
                  <Link
                    href="/images"
                    className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17241C]/90 hover:bg-[#1E2E24] text-[#E8EEE8] border border-[#29372D] text-xs font-semibold"
                  >
                    <ImageIcon className="w-4 h-4 text-[#9BA99F]" />
                    <span>{tx("Photo Gallery", { hi: "फ़ोटो गैलरी" })}</span>
                  </Link>
                </div>
              </div>
            </section>

            {/* Executive 4 KPI Row */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <MetricCard
                label={tx("Soil Tests", { hi: "मृदा परीक्षण", kn: "ಮಣ್ಣು ಪರೀಕ್ಷೆಗಳು", ta: "மண் சோதனைகள்" })}
                value={summary.total_records}
                unit={tx("reports", { hi: "रिपोर्ट" })}
                accent="forest"
                icon={<ClipboardList className="w-4 h-4" />}
                href="/records"
              />
              <MetricCard
                label={tx("Average Soil Health", { hi: "औसत मृदा स्वास्थ्य" })}
                value={avgAdvisory ? Math.round(avgAdvisory.overall_shi) : "—"}
                unit="/ 100"
                accent="gold"
                badgeLabel={avgAdvisory ? translateTerm(avgAdvisory.rating) : undefined}
                badgeTone={avgAdvisory ? toneFromStatus(avgAdvisory.rating) : "neutral"}
                tooltip={tx("Overall average across your saved soil reports.", {
                  hi: "आपकी सभी सहेजी गई रिपोर्टों का औसत स्वास्थ्य स्कोर।",
                })}
                icon={<TrendingUp className="w-4 h-4" />}
              />
              <MetricCard
                label={tx("Tracked Fields", { hi: "ट्रैक किए गए खेत" })}
                value={trackedFieldCount || 1}
                unit={tx("fields", { hi: "खेत" })}
                icon={<Layers className="w-4 h-4" />}
                href="/settings"
              />
              <MetricCard
                label={tx("Field Photos", { hi: "खेत की तस्वीरें" })}
                value={images.length}
                unit={tx("photos", { hi: "तस्वीरें" })}
                badgeLabel={tx("Smart Photo Check", { hi: "स्मार्ट फ़ोटो जांच" })}
                badgeTone="optimal"
                icon={<Camera className="w-4 h-4" />}
                href="/images"
              />
            </section>

            {/* Latest Test Intelligence */}
            {latestRecord && latestAdvisory && (
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-5 ss-card p-6 flex flex-col justify-between gap-6">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h2 className="text-base sm:text-lg font-semibold text-[#E8EEE8]">
                        {tx("Latest Test Health", { hi: "नवीनतम परीक्षण स्वास्थ्य" })}
                      </h2>
                      <p className="text-xs text-[#9BA99F] mt-0.5 tabular-nums">
                        {latestRecord.sample_code}
                        {latestRecord.farm_field ? ` · ${latestRecord.farm_field}` : ""}
                      </p>
                    </div>
                    <StatusBadge label={formatShortDate(latestRecord.created_at)} tone="neutral" />
                  </div>

                  <div className="py-1 flex flex-col items-center gap-3">
                    <SoilHealthGauge
                      score={latestAdvisory.overall_shi}
                      rating={translateTerm(latestAdvisory.rating)}
                      size="lg"
                      variant="gold"
                      subtitle={tx("Matched to your soil's nutrients & moisture", {
                        hi: "आपकी मिट्टी के पोषक तत्वों और नमी पर आधारित",
                      })}
                    />
                    <button
                      type="button"
                      onClick={() => void handleToggleDashboardSpeak()}
                      className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C5A66A] hover:bg-[#D2B67E] text-[#090E0B] text-xs font-bold shadow-sm"
                    >
                      {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>
                        {speaking ? tx("Stop Summary Audio") : tx("Listen to Field Advisory")}
                      </span>
                    </button>
                  </div>

                  {(voiceNote || spokenScript) && (
                    <div className="rounded-xl border border-[#29372D] bg-[#0D1410] p-3.5 space-y-1.5 relative">
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceNote("");
                          setSpokenScript("");
                        }}
                        aria-label={tx("Close")}
                        className="absolute top-2.5 right-2.5 text-[#9BA99F] hover:text-[#E8EEE8]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      {voiceNote && (
                        <p className="text-[11px] font-medium text-[#C5A66A] pr-5">{voiceNote}</p>
                      )}
                      {spokenScript && (
                        <div className="space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9BA99F]">
                            {tx("Spoken Advisory Script")}
                          </p>
                          <p className="text-xs text-[#E8EEE8] leading-relaxed">{spokenScript}</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-2.5 pt-3 border-t border-[#29372D]">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
                      {tx("Key Focus Areas", { hi: "मुख्य ध्यान बिंदु" })}
                    </p>
                    <div className="space-y-2">
                      {alertsAndActions.map((alert, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[#29372D] bg-[#17241C] p-3 flex items-start gap-2.5"
                        >
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              alert.tone === "optimal"
                                ? "text-[#25A56A]"
                                : alert.tone === "deficient"
                                  ? "text-[#D96B6B]"
                                  : "text-[#D99B38]"
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#E8EEE8]">{alert.title}</p>
                            <p className="text-[11px] text-[#9BA99F] mt-0.5 leading-relaxed">{alert.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 ss-card p-6 flex flex-col gap-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base sm:text-lg font-semibold text-[#E8EEE8]">
                        {tx("Latest Test Nutrients", { hi: "नवीनतम परीक्षण पोषक तत्व" })}
                      </h2>
                      <p className="text-xs text-[#9BA99F] mt-0.5">
                        {tx("From sample", { hi: "नमूना:" })}{" "}
                        <span className="font-mono font-semibold text-[#C5A66A] tabular-nums">
                          {latestRecord.sample_code}
                        </span>
                      </p>
                    </div>
                    <Link
                      href="/records"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#25A56A] hover:text-[#6BD49E]"
                    >
                      <span>{tx("Open full report", { hi: "पूरी रिपोर्ट खोलें" })}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <NutrientIndicator
                      compact
                      symbol="N"
                      label={tx("Nitrogen — Leaf Growth", { hi: "नाइट्रोजन — पत्तियाँ" })}
                      value={latestRecord.nitrogen}
                      unit="mg/kg"
                      idealRangeLabel="100 – 160 mg/kg"
                      idealMin={100}
                      idealMax={160}
                      maxScale={240}
                      status={translateTerm(latestAdvisory.parameters.nitrogen.status)}
                    />
                    <NutrientIndicator
                      compact
                      symbol="P"
                      label={tx("Phosphorus — Roots", { hi: "फॉस्फोरस — जड़ें" })}
                      value={latestRecord.phosphorus}
                      unit="mg/kg"
                      idealRangeLabel="30 – 60 mg/kg"
                      idealMin={30}
                      idealMax={60}
                      maxScale={120}
                      status={translateTerm(latestAdvisory.parameters.phosphorus.status)}
                    />
                    <NutrientIndicator
                      compact
                      symbol="K"
                      label={tx("Potassium — Resilience", { hi: "पोटाशियम — मजबूती" })}
                      value={latestRecord.potassium}
                      unit="mg/kg"
                      idealRangeLabel="40 – 140 mg/kg"
                      idealMin={40}
                      idealMax={140}
                      maxScale={220}
                      status={translateTerm(latestAdvisory.parameters.potassium.status)}
                    />
                    <NutrientIndicator
                      compact
                      symbol="pH"
                      label={tx("Soil pH — Absorption", { hi: "मृदा pH — अवशोषण" })}
                      value={latestRecord.ph}
                      unit="pH"
                      idealRangeLabel="6.0 – 7.5 pH"
                      idealMin={6.0}
                      idealMax={7.5}
                      maxScale={14}
                      status={translateTerm(latestAdvisory.parameters.ph.status)}
                    />
                    <NutrientIndicator
                      compact
                      symbol="OM"
                      label={tx("Organic Matter", { hi: "जैविक पदार्थ" })}
                      value={latestRecord.organic_matter}
                      unit="%"
                      idealRangeLabel="2.5 – 5.0 %"
                      idealMin={2.5}
                      idealMax={5.0}
                      maxScale={10}
                      status={translateTerm(latestAdvisory.parameters.organic_matter.status)}
                    />
                    <NutrientIndicator
                      compact
                      symbol="H2O"
                      label={tx("Soil Moisture", { hi: "मिट्टी की नमी" })}
                      value={latestRecord.moisture}
                      unit="%"
                      idealRangeLabel="18 – 35 %"
                      idealMin={18}
                      idealMax={35}
                      maxScale={70}
                      status={translateTerm(latestAdvisory.parameters.moisture.status)}
                    />
                  </div>

                  <div className="mt-auto pt-4 border-t border-[#29372D] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
                        {tx("What To Do Next")}
                      </p>
                      <span className="text-[11px] text-[#9BA99F]">{tx("kg / hectare")}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl border border-[#29372D] bg-[#17241C] px-3.5 py-2.5">
                        <p className="text-[11px] text-[#9BA99F] truncate">{tx("Urea (For Leaf Growth)")}</p>
                        <p className="text-base font-bold text-[#E8EEE8] tabular-nums mt-0.5">
                          {latestAdvisory.fertilizer_recommendations.recommended_urea_kg_ha}{" "}
                          <span className="text-[11px] font-normal text-[#9BA99F]">kg/ha</span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#29372D] bg-[#17241C] px-3.5 py-2.5">
                        <p className="text-[11px] text-[#9BA99F] truncate">{tx("DAP (For Strong Roots)")}</p>
                        <p className="text-base font-bold text-[#E8EEE8] tabular-nums mt-0.5">
                          {latestAdvisory.fertilizer_recommendations.recommended_dap_kg_ha}{" "}
                          <span className="text-[11px] font-normal text-[#9BA99F]">kg/ha</span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#29372D] bg-[#17241C] px-3.5 py-2.5">
                        <p className="text-[11px] text-[#9BA99F] truncate">{tx("MOP (For Crop Resilience)")}</p>
                        <p className="text-base font-bold text-[#E8EEE8] tabular-nums mt-0.5">
                          {latestAdvisory.fertilizer_recommendations.recommended_mop_kg_ha}{" "}
                          <span className="text-[11px] font-normal text-[#9BA99F]">kg/ha</span>
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Analytics Charts Row */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6">
                <ChartCard
                  title={tx("Average Soil Health", { hi: "औसत मृदा स्वास्थ्य" })}
                  subtitle={tx("Your Field's Average Nutrients vs. healthy crop target.", {
                    hi: "आपके खेतों के औसत पोषक तत्व बनाम स्वस्थ लक्ष्य।",
                  })}
                  scopeTag={txf("{count} tests combined", { count: summary.total_records })}
                >
                  {mounted && meanComparisonChartData.length > 0 ? (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={meanComparisonChartData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                          <XAxis dataKey="nutrient" tick={{ fill: chartTickColor, fontSize: 12 }} axisLine={{ stroke: chartAxisStroke }} />
                          <YAxis tick={{ fill: chartTickColor, fontSize: 12 }} axisLine={{ stroke: chartAxisStroke }} unit=" mg/kg" width={74} />
                          <Tooltip
                            contentStyle={chartTooltipStyle}
                            itemStyle={{ color: chartTooltipItemColor }}
                            labelStyle={{ color: chartTooltipLabelColor, fontWeight: 600 }}
                          />
                          <Legend wrapperStyle={{ fontSize: "12px", color: chartTickColor }} />
                          <Bar
                            dataKey="average"
                            name={tx("Your Field Average (mg/kg)", { hi: "खेत औसत (mg/kg)" })}
                            fill="#25A56A"
                            radius={[6, 6, 0, 0]}
                          />
                          <Bar
                            dataKey="targetMidpoint"
                            name={tx("Healthy Target (mg/kg)", { hi: "स्वस्थ लक्ष्य (mg/kg)" })}
                            fill="#C5A66A"
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : null}
                </ChartCard>
              </div>

              <div className="lg:col-span-6">
                <ChartCard
                  title={tx("Soil pH & Moisture Over Time", { hi: "समय के साथ pH और नमी" })}
                  subtitle={tx("How soil acidity and water holding have shifted across your recent tests.", {
                    hi: "हाल के परीक्षणों में pH और नमी में बदलाव।",
                  })}
                  scopeTag={txf("{count} recent tests", { count: historicalChartData.length })}
                >
                  {mounted && historicalChartData.length > 0 ? (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={historicalChartData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={chartGridStroke} />
                          <XAxis dataKey="label" tick={{ fill: chartTickColor, fontSize: 11 }} axisLine={{ stroke: chartAxisStroke }} />
                          <YAxis yAxisId="ph" domain={[0, 14]} tick={{ fill: chartTooltipLabelColor, fontSize: 12 }} axisLine={{ stroke: chartAxisStroke }} width={40} />
                          <YAxis
                            yAxisId="moisture"
                            orientation="right"
                            domain={[0, 100]}
                            unit="%"
                            tick={{ fill: "#25A56A", fontSize: 12 }}
                            axisLine={{ stroke: chartAxisStroke }}
                            width={48}
                          />
                          <Tooltip
                            contentStyle={chartTooltipStyle}
                            itemStyle={{ color: chartTooltipItemColor }}
                            labelStyle={{ color: chartTooltipLabelColor, fontWeight: 600 }}
                          />
                          <Legend wrapperStyle={{ fontSize: "12px", color: chartTickColor }} />
                          <Line
                            yAxisId="ph"
                            type="monotone"
                            dataKey="ph"
                            name={tx("Soil pH (0–14)")}
                            stroke="#C5A66A"
                            strokeWidth={2.5}
                            dot={{ r: 3.5, fill: "#C5A66A" }}
                          />
                          <Line
                            yAxisId="moisture"
                            type="monotone"
                            dataKey="moisture"
                            name={tx("Moisture (%)")}
                            stroke="#25A56A"
                            strokeWidth={2.5}
                            dot={{ r: 3.5, fill: "#25A56A" }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="h-[260px] flex items-center justify-center text-sm text-[#9BA99F]">
                      {tx("Add at least two tests to see trends over time.", {
                        hi: "प्रवृत्ति देखने के लिए कम से कम दो परीक्षण जोड़ें।",
                      })}
                    </div>
                  )}
                </ChartCard>
              </div>
            </section>

            {/* Bottom Row: Top Crops + Recent Reports */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 ss-card p-6 space-y-4">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-[#E8EEE8]">
                    {tx("Best Crops for Your Soil", { hi: "आपकी मिट्टी के लिए सर्वोत्तम फसलें" })}
                  </h2>
                  <p className="text-xs text-[#9BA99F] mt-0.5">
                    {tx("Matched to your soil's nutrients & moisture.", {
                      hi: "आपकी मिट्टी के पोषक तत्वों और नमी के अनुसार उपयुक्त फसलें।",
                    })}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {topCrops.map((crop) => (
                    <CropRecommendationCard key={crop.id} crop={crop} compact />
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 ss-card p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-semibold text-[#E8EEE8]">
                      {tx("Recent Reports", { hi: "हालिया रिपोर्ट" })}
                    </h2>
                    <p className="text-xs text-[#9BA99F] mt-0.5">
                      {tx("Your latest saved soil tests", { hi: "आपके नवीनतम सहेजे गए मृदा परीक्षण" })}
                    </p>
                  </div>
                  <Link
                    href="/records"
                    className="text-xs font-semibold text-[#25A56A] hover:text-[#6BD49E] inline-flex items-center gap-1"
                  >
                    <span>{tx("See all", { hi: "सभी देखें" })}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="space-y-2.5">
                  {summary.recent.map((item) => (
                    <Link
                      key={item.id}
                      href="/records"
                      className="block rounded-xl border border-[#29372D] bg-[#17241C] hover:border-[#36493B] hover:bg-[#1C2C22] px-4 py-3 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#E8EEE8] truncate tabular-nums">
                            {item.sample_code}
                            {item.farm_field ? ` · ${item.farm_field}` : ""}
                          </p>
                          <p className="text-[11px] text-[#9BA99F] mt-0.5 tabular-nums">
                            N: {item.nitrogen} · P: {item.phosphorus} · K: {item.potassium} mg/kg · pH {item.ph}
                          </p>
                        </div>
                        <span className="text-[11px] text-[#C5A66A] shrink-0 tabular-nums">
                          {formatShortDate(item.created_at)}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
