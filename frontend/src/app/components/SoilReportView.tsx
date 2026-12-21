"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  Cpu,
  Download,
  FlaskConical,
  History,
  Microscope,
  TrendingUp,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  FullAssessmentResult,
  MlExplanationResponse,
  MlPredictionResponse,
  SoilAdvisory,
  SoilTrendReport,
  mlApi,
  soilImageFileUrl,
  soilImagesApi,
  soilRecordsApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";
import CropRecommendationCard from "./CropRecommendationCard";
import ImageViewer, { ImageStageItem } from "./ImageViewer";
import NutrientIndicator from "./NutrientIndicator";
import SoilHealthGauge from "./SoilHealthGauge";
import StatusBadge, { toneFromStatus } from "./StatusBadge";

function formatShortDate(iso?: string | null) {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function SoilReportView({
  recordId,
  sampleCode,
  farmField,
  advisory,
  mlPrediction,
  fullAssessment,
  measurements,
  speaking,
  voiceNote,
  spokenScript,
  onToggleSpeak,
}: {
  recordId?: number | null;
  sampleCode?: string;
  farmField?: string | null;
  advisory: SoilAdvisory;
  mlPrediction?: MlPredictionResponse | null;
  fullAssessment?: FullAssessmentResult | null;
  measurements: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    ph: number;
    organic_matter: number;
    moisture: number;
  };
  speaking: boolean;
  voiceNote?: string;
  spokenScript?: string | null;
  onToggleSpeak: () => void;
}) {
  const { tx, txf, translateTerm } = useI18n();
  const [seasonFilter, setSeasonFilter] = useState<
    "all" | "kharif" | "rabi" | "year-round"
  >("all");
  const [showNotRecommended, setShowNotRecommended] = useState(false);
  const [shapExplanation, setShapExplanation] = useState<MlExplanationResponse | null>(null);
  const [fieldHistory, setFieldHistory] = useState<SoilTrendReport | null>(null);

  const fertility =
    fullAssessment?.ml_soil_fertility ?? mlPrediction?.soil_fertility_prediction ?? null;
  const cnnClassification = fullAssessment?.cnn_soil_classification ?? null;
  const effectiveMlPrediction = fullAssessment?.ml_npk_prediction ?? mlPrediction ?? null;
  const npkRegression =
    fullAssessment?.npk_regression ?? effectiveMlPrediction?.npk_regression ?? null;
  const visual = fullAssessment?.visual_analysis ?? null;
  const primaryImage = fullAssessment?.images?.[0] ?? null;
  const assessedDate = formatShortDate(fullAssessment?.record?.created_at);

  const { nitrogen, phosphorus, potassium, ph, organic_matter, moisture } = measurements;

  React.useEffect(() => {
    let active = true;
    if (fertility?.available) {
      mlApi
        .explain({ nitrogen, phosphorus, potassium, ph, organic_matter, moisture })
        .then((res) => {
          if (active) setShapExplanation(res);
        })
        .catch(() => {
          if (active) setShapExplanation(null);
        });
    }
    if (farmField && farmField.trim()) {
      soilRecordsApi
        .trends(farmField.trim())
        .then((res) => {
          if (active) setFieldHistory(res);
        })
        .catch(() => {
          if (active) setFieldHistory(null);
        });
    }
    return () => {
      active = false;
    };
  }, [fertility?.available, farmField, nitrogen, phosphorus, potassium, ph, organic_matter, moisture]);

  const imageStages: ImageStageItem[] = useMemo(() => {
    if (!primaryImage) return [];
    const list: ImageStageItem[] = [
      {
        id: "original",
        label: tx("Original Photo", { hi: "मूल फ़ोटो", kn: "ಮೂಲ ಫೋಟೋ", ta: "அசல் படம்" }),
        src: soilImageFileUrl(primaryImage.image_id, "original"),
        shows: tx("The original soil photograph captured from your device or camera.", {
          hi: "आपके कैमरे या डिवाइस से ली गई मूल मिट्टी की फ़ोटो।",
        }),
        doesNotProve: tx("A photo alone cannot measure exact chemical NPK or pH numbers.", {
          hi: "केवल फ़ोटो रासायनिक NPK या pH मान नहीं मापती।",
        }),
      },
    ];
    if (primaryImage.has_corrected) {
      list.push({
        id: "corrected",
        label: tx("Lighting Balanced", { hi: "रोशनी संतुलित" }),
        src: soilImageFileUrl(primaryImage.image_id, "corrected"),
        shows: tx("Automatic lighting adjustment to reduce harsh sunlight or shadow tints.", {
          hi: "तेज़ धूप या छाया का असर कम करने के लिए स्वचालित रोशनी संतुलन।",
        }),
        doesNotProve: tx("Improves visual clarity for inspection, not lab nutrient readings.", {
          hi: "यह दृश्य स्पष्टता बढ़ाता है, प्रयोगशाला मान नहीं।",
        }),
      });
    }
    if (primaryImage.has_segmented) {
      list.push({
        id: "segmented",
        label: tx("Soil Focus View", { hi: "मिट्टी मुख्य दृश्य" }),
        src: soilImageFileUrl(primaryImage.image_id, "segmented"),
        shows: tx("Isolates the soil grains from surrounding background clutter.", {
          hi: "आसपास की पृष्ठभूमि से मिट्टी को अलग दिखाता है।",
        }),
        doesNotProve: tx("Highlights visible topsoil, not nutrients deeper in the root zone.", {
          hi: "यह केवल ऊपरी मिट्टी दिखाता है, जड़ क्षेत्र की गहराई नहीं।",
        }),
      });
    }
    list.push({
      id: "saliency",
      label: tx("Humus & Texture View", { hi: "ह्यूमस और बनावट" }),
      src: soilImagesApi.explainHeatmapUrl(primaryImage.image_id),
      shows: tx("Highlights dark organic humus patches and coarse vs smooth grain texture.", {
        hi: "गहरे जैविक ह्यूमस और मिट्टी की कण बनावट को उजागर करता है।",
      }),
      doesNotProve: tx("Shows surface colour and texture cues rather than chemical nitrogen.", {
        hi: "यह सतही रंग और बनावट दर्शाता है, सीधे नाइट्रोजन मात्रा नहीं।",
      }),
    });
    if (cnnClassification?.available) {
      list.push({
        id: "gradcam",
        label: tx("Soil Focus Map", { hi: "मृदा फ़ोकस मानचित्र" }),
        src: soilImagesApi.gradcamUrl(primaryImage.image_id),
        badge: tx("AI Soil Texture Scan", { hi: "AI बनावट स्कैन" }),
        shows: tx("Warm highlighted spots show where the AI focused to judge soil grain size.", {
          hi: "नारंगी/लाल क्षेत्र दिखाते हैं कि AI ने मिट्टी की बनावट जांचते समय कहाँ ध्यान दिया।",
        }),
        doesNotProve: tx("Explains grain texture focus, not chemical fertility or crop yield.", {
          hi: "यह कण आकार पर ध्यान दिखाता है, रासायनिक उर्वरता नहीं।",
        }),
      });
    }
    return list;
  }, [primaryImage, cnnClassification, tx]);

  const filteredCrops = useMemo(() => {
    const list = advisory.crops || [];
    if (seasonFilter === "all") return list;
    return list.filter((crop) => {
      const s = (crop.season || "").toLowerCase();
      if (seasonFilter === "kharif") return s.includes("kharif");
      if (seasonFilter === "rabi") return s.includes("rabi");
      return s.includes("year");
    });
  }, [advisory.crops, seasonFilter]);

  const suitableCrops = useMemo(
    () => filteredCrops.filter((c) => c.recommendation_category !== "Not Recommended"),
    [filteredCrops],
  );
  const unsuitableCrops = useMemo(
    () => filteredCrops.filter((c) => c.recommendation_category === "Not Recommended"),
    [filteredCrops],
  );

  const { fertilizer_recommendations: fert } = advisory;
  const fallback = effectiveMlPrediction?.rule_based_fallback;
  const topThreeCrops = useMemo(() => (advisory.crops || []).slice(0, 3), [advisory.crops]);

  const shapDrivers = useMemo(
    () => shapExplanation?.soil_fertility_explanation?.top_drivers ?? [],
    [shapExplanation],
  );
  const maxShapAbs = useMemo(
    () => Math.max(0.01, ...shapDrivers.map((d) => Math.abs(d.shap_value))),
    [shapDrivers],
  );

  const regressionEntries = useMemo(() => {
    if (!npkRegression?.available || !npkRegression.nutrients) return [];
    return (["nitrogen", "phosphorus", "potassium"] as const)
      .map((key) => ({ key, item: npkRegression.nutrients?.[key] }))
      .filter((entry) => Boolean(entry.item?.available && entry.item.predicted_concentration !== undefined));
  }, [npkRegression]);

  return (
    <div className="space-y-6 ss-fade-up">
      {/* Executive Header Banner */}
      <div className="ss-card overflow-hidden">
        <div className="ss-hero-banner relative bg-gradient-to-br from-[#0B140F] via-[#111B15] to-[#174B35]/75 text-[#E8EEE8] p-6 sm:p-8">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#17241C] border border-[#C5A66A]/35 text-[#C5A66A] text-xs font-semibold">
                  <FlaskConical className="w-3.5 h-3.5" />
                  {tx("Your Soil Health Plan", {
                    hi: "आपकी मृदा स्वास्थ्य योजना",
                    kn: "ನಿಮ್ಮ ಮಣ್ಣಿನ ಆರೋಗ್ಯ ಯೋಜನೆ",
                    ta: "உங்கள் மண் ஆரோக்கியத் திட்டம்",
                  })}
                </span>
                {sampleCode && (
                  <span className="px-3 py-1 rounded-full bg-[#090E0B]/80 border border-[#29372D] text-[#E8EEE8] text-xs font-mono font-semibold tabular-nums">
                    {sampleCode}
                  </span>
                )}
                {assessedDate && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#17241C] border border-[#29372D] text-[#9BA99F] text-xs tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-[#C5A66A]" />
                    {assessedDate}
                  </span>
                )}
              </div>

              <div>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#E8EEE8]">
                  {farmField || tx("Farm Soil Summary", { hi: "खेत मृदा सारांश", kn: "ಕೃಷಿ ಭೂಮಿ ಸಾರಾಂಶ" })}
                </h2>
                <p className="text-sm text-[#9BA99F] mt-1 max-w-2xl leading-relaxed">
                  {tx("Matched to your soil's nutrients & moisture to guide fertilizer care and best seasonal crops.", {
                    hi: "आपकी मिट्टी के पोषक तत्वों और नमी के अनुसार उर्वरक और सर्वोत्तम मौसमी फसलों की सलाह।",
                  })}
                </p>
              </div>

              {/* Listen + PDF Export */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onToggleSpeak}
                  className="ss-btn-tactile inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-[#C5A66A] hover:bg-[#D2B67E] text-[#090E0B] text-sm font-bold shadow-md"
                >
                  {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  <span>
                    {speaking
                      ? tx("Stop Summary Audio", { hi: "आवाज़ रोकें" })
                      : tx("Listen to Summary", { hi: "सारांश सुनें", kn: "ಸಾರಾಂಶ ಕೇಳಿ", ta: "சுருக்கத்தைக் கேளுங்கள்" })}
                  </span>
                </button>

                {recordId && (
                  <a
                    href={soilRecordsApi.reportPdfUrl(recordId)}
                    className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#17241C] hover:bg-[#1E2E24] text-[#E8EEE8] border border-[#29372D] text-xs sm:text-sm font-semibold"
                  >
                    <Download className="w-4 h-4 text-[#25A56A]" />
                    <span>
                      {tx("Download PDF Report", { hi: "PDF रिपोर्ट डाउनलोड करें", kn: "PDF ವರದಿ ಡೌನ್‌ಲೋಡ್", ta: "PDF அறிக்கையைப் பதிவிறக்கவும்" })}
                    </span>
                  </a>
                )}
              </div>

              {(voiceNote || spokenScript) && (
                <div className="bg-[#090E0B]/75 border border-[#29372D] rounded-xl px-4 py-3 space-y-1.5 max-w-2xl">
                  {voiceNote && (
                    <p className="text-xs font-medium text-[#C5A66A]">{voiceNote}</p>
                  )}
                  {spokenScript && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA99F]">
                        {tx("Spoken Advisory Script")}
                      </p>
                      <p className="text-xs text-[#E8EEE8] leading-relaxed">{spokenScript}</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="shrink-0 bg-[#090E0B]/75 border border-[#29372D] backdrop-blur-xs rounded-2xl px-6 py-5 flex items-center justify-center">
              <SoilHealthGauge
                score={advisory.overall_shi}
                rating={translateTerm(advisory.rating)}
                size="md"
                variant="gold"
                methodologyNote={tx("Source: Your Lab Report", {
                  hi: "स्रोत: आपकी लैब रिपोर्ट",
                })}
              />
            </div>
          </div>
        </div>

        {/* Clean Plain Attribution Strip */}
        <div className="bg-[#17241C] px-6 py-3 border-t border-[#29372D] flex flex-wrap items-center gap-2.5 text-xs text-[#9BA99F]">
          <StatusBadge label={tx("Source: Your Lab Report", { hi: "स्रोत: आपकी लैब रिपोर्ट" })} tone="neutral" />
          <StatusBadge label={tx("Matched to your soil's nutrients & moisture", { hi: "पोषक तत्व और नमी पर आधारित" })} tone="rule" />
          {(fertility?.available || cnnClassification?.available || npkRegression?.available) && (
            <StatusBadge label={tx("AI Fertility & Photo Insights Included", { hi: "AI उर्वरता व फ़ोटो जांच शामिल" })} tone="ml" />
          )}
        </div>
      </div>

      {/* SECTION 1: WHAT TO DO NEXT (Fertilizer Prescriptions + Split Schedule + Top 3 Crops) */}
      <section className="ss-card p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-[#E8EEE8]">
              {tx("What To Do Next", {
                hi: "आगे क्या करें",
                kn: "ಮುಂದೆ ಏನು ಮಾಡಬೇಕು",
                ta: "அடுத்து என்ன செய்ய வேண்டும்",
              })}
            </h3>
            <p className="text-xs text-[#9BA99F] mt-0.5">
              {tx("Recommended fertilizer amounts per hectare and your best crop choices for this soil.", {
                hi: "प्रति हेक्टेयर अनुशंसित उर्वरक मात्रा और इस मिट्टी के लिए सर्वोत्तम फसल विकल्प।",
              })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {typeof fert.dap_nitrogen_credit_kg_ha === "number" && fert.dap_nitrogen_credit_kg_ha > 0 && (
              <StatusBadge
                label={`DAP N credit: ${fert.dap_nitrogen_credit_kg_ha} kg/ha`}
                tone="gold"
              />
            )}
            <StatusBadge label={tx("kg / hectare")} tone="rule" />
          </div>
        </div>

        {/* Fertilizer Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#17241C] border border-[#29372D] p-4">
            <p className="text-xs font-semibold text-[#9BA99F]">{tx("Urea (For Leaf Growth)", { hi: "यूरिया (पत्तियों के लिए)" })}</p>
            <p className="text-2xl font-bold text-[#E8EEE8] mt-1 tabular-nums">
              {fert.recommended_urea_kg_ha} <span className="text-xs font-medium text-[#9BA99F]">kg/ha</span>
            </p>
            <p className="text-[11px] text-[#9BA99F] mt-1 tabular-nums">
              {fert.nitrogen_deficit_mg_kg > 0
                ? txf("Boosts Nitrogen ({val} mg/kg needed)", {
                    val: fert.nitrogen_deficit_mg_kg,
                  })
                : tx("Nitrogen level is sufficient", { hi: "नाइट्रोजन पर्याप्त है" })}
            </p>
          </div>

          <div className="rounded-xl bg-[#17241C] border border-[#29372D] p-4">
            <p className="text-xs font-semibold text-[#9BA99F]">{tx("DAP (For Strong Roots)", { hi: "DAP (मजबूत जड़ों के लिए)" })}</p>
            <p className="text-2xl font-bold text-[#E8EEE8] mt-1 tabular-nums">
              {fert.recommended_dap_kg_ha} <span className="text-xs font-medium text-[#9BA99F]">kg/ha</span>
            </p>
            <p className="text-[11px] text-[#9BA99F] mt-1 tabular-nums">
              {fert.phosphorus_deficit_mg_kg > 0
                ? txf("Boosts Phosphorus ({val} mg/kg needed)", {
                    val: fert.phosphorus_deficit_mg_kg,
                  })
                : tx("Phosphorus level is sufficient", { hi: "फॉस्फोरस पर्याप्त है" })}
            </p>
          </div>

          <div className="rounded-xl bg-[#17241C] border border-[#29372D] p-4">
            <p className="text-xs font-semibold text-[#9BA99F]">{tx("MOP (For Crop Resilience)", { hi: "MOP (फसल मजबूती के लिए)" })}</p>
            <p className="text-2xl font-bold text-[#E8EEE8] mt-1 tabular-nums">
              {fert.recommended_mop_kg_ha} <span className="text-xs font-medium text-[#9BA99F]">kg/ha</span>
            </p>
            <p className="text-[11px] text-[#9BA99F] mt-1 tabular-nums">
              {fert.potassium_deficit_mg_kg > 0
                ? txf("Boosts Potassium ({val} mg/kg needed)", {
                    val: fert.potassium_deficit_mg_kg,
                  })
                : tx("Potassium level is sufficient", { hi: "पोटाश पर्याप्त है" })}
            </p>
          </div>
        </div>

        {/* Cautions */}
        {fert.cautions && fert.cautions.length > 0 && (
          <div className="rounded-xl bg-[#2A1F0E] border border-[#5B441C] p-4 space-y-1.5">
            <p className="text-xs font-semibold text-[#E8BA67] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-[#D99B38]" />
              {tx("Important Field Advice", { hi: "महत्वपूर्ण खेत सलाह" })}
            </p>
            <ul className="list-disc pl-4 text-xs text-[#DFC48E] space-y-1">
              {fert.cautions.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Split Schedule */}
        {fert.application_schedule && fert.application_schedule.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
              {tx("When to Apply Fertilizer", { hi: "उर्वरक कब डालें" })}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {fert.application_schedule.map((item, idx) => (
                <div key={idx} className="rounded-xl border border-[#29372D] bg-[#0D1410] p-3.5 space-y-1.5">
                  <p className="text-xs font-semibold text-[#E8EEE8]">{item.stage}</p>
                  <p className="text-[11px] text-[#9BA99F]">{item.timing}</p>
                  <div className="pt-1 flex flex-wrap gap-2 text-[11px] font-semibold text-[#25A56A] tabular-nums">
                    <span>Urea: {item.urea_kg_ha}</span>
                    <span>· DAP: {item.dap_kg_ha}</span>
                    <span>· MOP: {item.mop_kg_ha} kg/ha</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Top 3 Crops Quick Highlight */}
        {topThreeCrops.length > 0 && (
          <div className="space-y-3 pt-3 border-t border-[#29372D]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
              {tx("Top 3 Crops for Your Field", { hi: "आपके खेत के लिए शीर्ष 3 फसलें" })}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {topThreeCrops.map((crop) => (
                <div key={crop.id} className="rounded-xl border border-[#25A56A]/25 bg-[#12261C] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#E8EEE8]">{translateTerm(crop.name)}</span>
                    <span className="px-2 py-0.5 rounded-md bg-[#111B15] border border-[#C5A66A]/35 text-[#C5A66A] text-[11px] font-semibold tabular-nums">
                      {Math.round(crop.suitability_score)}% {tx("match")}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9BA99F]">{translateTerm(crop.season)}</p>
                  <p className="text-xs text-[#C7D4C9] leading-relaxed">
                    {crop.match_explanation || crop.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2: DETAILED SOIL NUTRIENT BARS */}
      <section className="ss-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-[#E8EEE8]">
              {tx("Detailed Soil Nutrients & Balance", {
                hi: "विस्तृत मिट्टी पोषक तत्व और संतुलन",
                kn: "ವಿವರವಾದ ಮಣ್ಣಿನ ಪೋಷಕಾಂಶಗಳು",
                ta: "விரிவான மண் ஊட்டச்சத்துக்கள்",
              })}
            </h3>
            <p className="text-xs text-[#9BA99F] mt-0.5">
              {tx("How each measurement from your lab report compares to healthy crop targets.", {
                hi: "आपकी लैब रिपोर्ट के प्रत्येक मान की स्वस्थ फसल सीमा से तुलना।",
              })}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <NutrientIndicator
            symbol="N"
            label={tx("Nitrogen — Leaf Growth", { hi: "नाइट्रोजन — पत्तियों का विकास" })}
            value={measurements.nitrogen}
            unit="mg/kg"
            idealRangeLabel="100 – 160 mg/kg"
            idealMin={100}
            idealMax={160}
            maxScale={240}
            status={translateTerm(advisory.parameters.nitrogen.status)}
            advice={advisory.parameters.nitrogen.advice}
          />
          <NutrientIndicator
            symbol="P"
            label={tx("Phosphorus — Root Strength", { hi: "फॉस्फोरस — जड़ों की मजबूती" })}
            value={measurements.phosphorus}
            unit="mg/kg"
            idealRangeLabel="30 – 60 mg/kg"
            idealMin={30}
            idealMax={60}
            maxScale={120}
            status={translateTerm(advisory.parameters.phosphorus.status)}
            advice={advisory.parameters.phosphorus.advice}
          />
          <NutrientIndicator
            symbol="K"
            label={tx("Potassium — Crop Resilience", { hi: "पोटाशियम — फसल सुरक्षा" })}
            value={measurements.potassium}
            unit="mg/kg"
            idealRangeLabel="40 – 140 mg/kg"
            idealMin={40}
            idealMax={140}
            maxScale={220}
            status={translateTerm(advisory.parameters.potassium.status)}
            advice={advisory.parameters.potassium.advice}
          />
          <NutrientIndicator
            symbol="pH"
            label={tx("Soil pH — Nutrient Uptake", { hi: "मृदा pH — पोषक अवशोषण" })}
            value={measurements.ph}
            unit="pH"
            idealRangeLabel="6.0 – 7.5 pH"
            idealMin={6.0}
            idealMax={7.5}
            maxScale={14}
            status={translateTerm(advisory.parameters.ph.status)}
            advice={advisory.parameters.ph.advice}
          />
          <NutrientIndicator
            symbol="OM"
            label={tx("Organic Matter — Soil Richness", { hi: "जैविक पदार्थ — मिट्टी उर्वरता" })}
            value={measurements.organic_matter}
            unit="%"
            idealRangeLabel="2.5 – 5.0 %"
            idealMin={2.5}
            idealMax={5.0}
            maxScale={10}
            status={translateTerm(advisory.parameters.organic_matter.status)}
            advice={advisory.parameters.organic_matter.advice}
          />
          <NutrientIndicator
            symbol="H2O"
            label={tx("Soil Moisture — Water Supply", { hi: "मिट्टी की नमी — जल उपलब्धता" })}
            value={measurements.moisture}
            unit="%"
            idealRangeLabel="18 – 35 %"
            idealMin={18}
            idealMax={35}
            maxScale={70}
            status={translateTerm(advisory.parameters.moisture.status)}
            advice={advisory.parameters.moisture.advice}
          />
        </div>
      </section>

      {/* SECTION 3: AI SOIL INSIGHTS, EXPLAINABILITY & REGRESSION */}
      {(fertility?.available || cnnClassification?.available || fallback || regressionEntries.length > 0) && (
        <section className="ss-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#E8EEE8]">
                {tx("AI Soil Insights", { hi: "AI मृदा विश्लेषण" })}
              </h3>
              <p className="text-xs text-[#9BA99F] mt-0.5">
                {tx("Additional fertility, regression context, and visual checks based on your sample.", {
                  hi: "आपके नमूने के आधार पर अतिरिक्त उर्वरता और दृश्य जांच।",
                })}
              </p>
            </div>
            <StatusBadge label="SoilSense AI" tone="ml" icon={<Cpu className="w-3 h-3" />} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {fertility?.available && fertility.prediction && (
              <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A66A]">
                  {tx("AI Fertility Rating", { hi: "AI उर्वरता स्तर" })}
                </span>
                <p className="text-xl font-bold text-[#E8EEE8]">{translateTerm(fertility.prediction)}</p>
                {fertility.confidence !== null && fertility.confidence !== undefined && (
                  <p className="text-xs text-[#9BA99F] tabular-nums">
                    {tx("Confidence:", { hi: "विश्वास स्तर:" })}{" "}
                    <strong className="text-[#E8EEE8]">{Math.round(fertility.confidence * 100)}%</strong>
                  </p>
                )}
              </div>
            )}

            {cnnClassification?.available && cnnClassification.prediction && (
              <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A66A]">
                  {tx("AI Soil Texture Scan", { hi: "AI मिट्टी बनावट स्कैन" })}
                </span>
                <p className="text-xl font-bold text-[#E8EEE8]">{translateTerm(cnnClassification.prediction)}</p>
                {typeof cnnClassification.confidence === "number" && (
                  <p className="text-xs text-[#9BA99F] tabular-nums">
                    {tx("Confidence:", { hi: "विश्वास स्तर:" })}{" "}
                    <strong className="text-[#E8EEE8]">{Math.round(cnnClassification.confidence * 100)}%</strong>
                  </p>
                )}
              </div>
            )}

            {fallback && (
              <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A66A]">
                  {tx("Rule-Based NPK Check", { hi: "पोषक तत्व स्थिति" })}
                </span>
                <div className="space-y-1.5 text-xs pt-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[#9BA99F]">{tx("Nitrogen")}</span>
                    <StatusBadge
                      label={translateTerm(fallback.assessments.nitrogen_status.classification)}
                      tone={toneFromStatus(fallback.assessments.nitrogen_status.classification)}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9BA99F]">{tx("Phosphorus")}</span>
                    <StatusBadge
                      label={translateTerm(fallback.assessments.phosphorus_status.classification)}
                      tone={toneFromStatus(fallback.assessments.phosphorus_status.classification)}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#9BA99F]">{tx("Potassium")}</span>
                    <StatusBadge
                      label={translateTerm(fallback.assessments.potassium_status.classification)}
                      tone={toneFromStatus(fallback.assessments.potassium_status.classification)}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* SHAP Feature Contributions */}
          {shapExplanation?.available && shapDrivers.length > 0 && (
            <div className="pt-4 border-t border-[#29372D] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
                  {tx("What Shaped Your AI Fertility Rating (SHAP)", { hi: "AI उर्वरता स्तर को प्रभावित करने वाले मुख्य तत्व" })}
                </p>
                {shapExplanation.shap_version && (
                  <span className="text-[11px] text-[#7D8C82] font-mono">
                    SHAP {shapExplanation.shap_version}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {shapDrivers.slice(0, 6).map((drv) => {
                  const positive = drv.shap_value >= 0;
                  const cleanFeature = drv.feature
                    .replace(/_/g, " ")
                    .replace(/\b\w/g, (c) => c.toUpperCase());
                  const pct = Math.min(100, Math.round((Math.abs(drv.shap_value) / maxShapAbs) * 100));
                  return (
                    <div
                      key={drv.feature}
                      className="rounded-xl border border-[#29372D] bg-[#0D1410] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#E8EEE8]">
                          {translateTerm(cleanFeature)}
                        </span>
                        <span
                          className={`text-[11px] font-mono font-semibold tabular-nums ${
                            positive ? "text-[#6BD49E]" : "text-[#E8BA67]"
                          }`}
                        >
                          {positive ? "+" : ""}
                          {drv.shap_value.toFixed(3)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#17241C] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${positive ? "bg-[#25A56A]" : "bg-[#D99B38]"}`}
                          style={{ width: `${Math.max(8, pct)}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-[#9BA99F]">
                        {positive
                          ? tx("Supports higher fertility score", { hi: "उर्वरता बढ़ाने में सहायक" })
                          : tx("Pulls fertility score lower", { hi: "उर्वरता स्तर सीमित करता है" })}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* LUCAS Cross-Dataset NPK Regression Context (Transparently Distinguished) */}
          {regressionEntries.length > 0 && (
            <div className="pt-4 border-t border-[#29372D] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A] flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>{tx("LUCAS Baseline Nutrient Estimates (ML Regression)", { hi: "LUCAS आधारभूत पोषक अनुमान (ML)" })}</span>
                </p>
                {npkRegression?.model_version && (
                  <StatusBadge label={`LUCAS v${npkRegression.model_version}`} tone="gold" />
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {regressionEntries.map(({ key, item }) =>
                  item ? (
                    <div
                      key={key}
                      className="rounded-xl border border-[#29372D] bg-[#0D1410] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase text-[#E8EEE8]">
                          {txf("Estimated {nutrient}", {
                            nutrient: tx(key.charAt(0).toUpperCase() + key.slice(1)),
                          })}
                        </span>
                        {item.threshold_interpretation && (
                          <StatusBadge
                            label={translateTerm(item.threshold_interpretation.status)}
                            tone={toneFromStatus(item.threshold_interpretation.status)}
                          />
                        )}
                      </div>
                      <p className="text-lg font-bold text-[#C5A66A] tabular-nums">
                        {item.predicted_concentration?.toFixed(2)} {item.unit}
                      </p>
                      {item.prediction_interval_80pct && (
                        <p className="text-[11px] text-[#9BA99F] tabular-nums">
                          {tx("80% interval:")} {item.prediction_interval_80pct.lower.toFixed(2)} –{" "}
                          {item.prediction_interval_80pct.upper.toFixed(2)} {item.unit}
                        </p>
                      )}
                      <p className="text-[11px] text-[#7D8C82]">
                        {item.lab_method} · {tx("Distinct from entered mg/kg lab values")}
                      </p>
                    </div>
                  ) : null,
                )}
              </div>
              {npkRegression?.ood_warnings && npkRegression.ood_warnings.length > 0 && (
                <p className="text-[11px] text-[#E8BA67] bg-[#2A1F0E] border border-[#5B441C] rounded-lg px-3 py-2">
                  {npkRegression.ood_warnings.join(" · ")}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {/* SECTION 4: SMART PHOTO SOIL CHECK */}
      {primaryImage && (
        <section className="ss-card p-6 space-y-4">
          <ImageViewer
            stages={imageStages}
            title={tx("Smart Photo Soil Check", { hi: "स्मार्ट फ़ोटो मृदा जांच" })}
            subtitle={
              visual
                ? `${visual.texture.estimated_class} · ${visual.soil_tone.organic_matter_visual_indicator}`
                : farmField || sampleCode || undefined
            }
          />
          {visual && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              <div className="rounded-xl bg-[#17241C] border border-[#29372D] p-3">
                <p className="text-[11px] text-[#9BA99F]">{tx("Soil Feel / Texture", { hi: "मिट्टी बनावट" })}</p>
                <p className="text-xs font-semibold text-[#E8EEE8] mt-0.5">
                  {translateTerm(visual.texture.estimated_class)}
                </p>
              </div>
              <div className="rounded-xl bg-[#17241C] border border-[#29372D] p-3">
                <p className="text-[11px] text-[#9BA99F]">{tx("Darkness / Humus Sign", { hi: "ह्यूमस संकेत" })}</p>
                <p className="text-xs font-semibold text-[#E8EEE8] mt-0.5">
                  {translateTerm(visual.soil_tone.organic_matter_visual_indicator)}
                </p>
              </div>
              <div className="rounded-xl bg-[#17241C] border border-[#29372D] p-3 col-span-2 sm:col-span-1">
                <p className="text-[11px] text-[#9BA99F]">{tx("Soil Colour Tone", { hi: "मिट्टी का रंग" })}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-[#E8EEE8]/25 shrink-0"
                    style={{ backgroundColor: visual.dominant_color_hex }}
                  />
                  <span className="text-xs font-mono font-semibold text-[#E8EEE8]">
                    {visual.dominant_color_hex}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SECTION 5: FULL CROP RECOMMENDATIONS */}
      <section className="ss-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-[#E8EEE8]">
              {tx("All Crop Choices by Season", {
                hi: "मौसम के अनुसार फसल विकल्प",
                kn: "ಋತುವಿನ ಪ್ರಕಾರ ಬೆಳೆ ಆಯ್ಕೆಗಳು",
                ta: "பருவத்திற்கு ஏற்ற பயிர் தேர்வுகள்",
              })}
            </h3>
            <p className="text-xs text-[#9BA99F] mt-0.5">
              {tx("Matched to your soil's nutrients & moisture.", {
                hi: "आपकी मिट्टी के पोषक तत्वों और नमी से मिलान।",
              })}
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-[#0D1410] p-1 border border-[#29372D] self-start">
            {(["all", "kharif", "rabi", "year-round"] as const).map((season) => (
              <button
                key={season}
                type="button"
                onClick={() => setSeasonFilter(season)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                  seasonFilter === season
                    ? "bg-[#174B35] text-[#E8EEE8]"
                    : "text-[#9BA99F] hover:text-[#E8EEE8]"
                }`}
              >
                {translateTerm(season)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {suitableCrops.map((crop) => (
            <CropRecommendationCard key={crop.id} crop={crop} />
          ))}
        </div>

        {/* Collapsible Less Suitable Crops */}
        {unsuitableCrops.length > 0 && (
          <div className="pt-2 border-t border-[#29372D]">
            <button
              type="button"
              onClick={() => setShowNotRecommended((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#9BA99F] hover:text-[#E8EEE8] transition-colors"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showNotRecommended ? "rotate-180" : ""}`}
              />
              <span>
                {showNotRecommended
                  ? txf("Hide less suitable crops ({count})", { count: unsuitableCrops.length })
                  : txf("Show {count} less suitable crops", { count: unsuitableCrops.length })}
              </span>
            </button>

            {showNotRecommended && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-3">
                {unsuitableCrops.map((crop) => (
                  <div
                    key={crop.id}
                    className="rounded-xl border border-[#5B272A]/70 bg-[#231214] p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#E8EEE8]">
                        {translateTerm(crop.name)}
                      </span>
                      <span className="text-xs font-semibold text-[#E58A8A] tabular-nums">
                        {Math.round(crop.suitability_score)}% {tx("match")}
                      </span>
                    </div>
                    <p className="text-xs text-[#9BA99F]">
                      {crop.limiting_factors?.length
                        ? `${tx("Limiting factors:")} ${crop.limiting_factors
                            .map((f) => translateTerm(f))
                            .join(", ")}`
                        : crop.description}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 5B: HISTORICAL FIELD COMPARISON */}
      {fieldHistory && fieldHistory.sample_count >= 2 && (
        <section className="ss-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-[#E8EEE8] flex items-center gap-2">
                <History className="w-4 h-4 text-[#C5A66A]" />
                <span>{txf("Field History · {field}", { field: farmField ?? "" })}</span>
              </h3>
              <p className="text-xs text-[#9BA99F] mt-0.5">
                {txf("Comparing {count} recorded soil checks for this field.", {
                  count: fieldHistory.sample_count,
                })}
              </p>
            </div>
            <StatusBadge
              label={txf("{count} checks", { count: fieldHistory.sample_count })}
              tone="neutral"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(["nitrogen", "phosphorus", "potassium", "ph", "moisture"] as const).map((metricKey) => {
              const metric = fieldHistory.trends[metricKey];
              if (!metric) return null;
              return (
                <div key={metricKey} className="rounded-xl bg-[#17241C] border border-[#29372D] p-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA99F]">
                    {tx(metricKey.charAt(0).toUpperCase() + metricKey.slice(1))}
                  </p>
                  <p className="text-sm font-bold text-[#E8EEE8] tabular-nums">
                    {metric.latest}
                  </p>
                  <StatusBadge
                    label={translateTerm(metric.direction)}
                    tone={metric.direction === "declining" ? "warning" : metric.direction === "increasing" ? "optimal" : "neutral"}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 6: COLLAPSED TECHNICAL DETAILS FOR AGRONOMISTS */}
      <details className="ss-card px-6 py-4 group">
        <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-[#9BA99F] hover:text-[#E8EEE8]">
          <span className="flex items-center gap-2">
            <Microscope className="w-4 h-4 text-[#C5A66A]" />
            <span>{tx("Technical Details (For Agronomists)", { hi: "तकनीकी विवरण (कृषि विशेषज्ञों के लिए)" })}</span>
          </span>
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="pt-4 mt-3 border-t border-[#29372D] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#9BA99F]">
          <div>
            <p className="font-semibold text-[#E8EEE8]">Soil Health Scoring Model</p>
            <p className="mt-0.5">Weighted agronomic index (pH 20%, N 20%, P 20%, K 15%, OM 15%, Moisture 10%).</p>
          </div>
          {fertility?.available && (
            <div>
              <p className="font-semibold text-[#E8EEE8]">Tabular Fertility Classifier</p>
              <p className="mt-0.5">{fertility.algorithm || "HistGradientBoosting"} · Version {fertility.model_version || "1.0.0"}</p>
            </div>
          )}
          {cnnClassification?.available && (
            <div>
              <p className="font-semibold text-[#E8EEE8]">Vision Particle-Size Model</p>
              <p className="mt-0.5">{cnnClassification.backbone || "ResNet-18"} · Grad-CAM + OpenCV foreground segmentation</p>
            </div>
          )}
          {fullAssessment?.cross_modal_notes && fullAssessment.cross_modal_notes.length > 0 && (
            <div className="sm:col-span-2">
              <p className="font-semibold text-[#E8EEE8]">Cross-Modal Notes</p>
              <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                {fullAssessment.cross_modal_notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
