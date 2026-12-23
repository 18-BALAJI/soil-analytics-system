"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Camera,
  ChevronDown,
  Eye,
  Filter,
  Image as ImageIcon,
  Microscope,
  Search,
  Trash2,
  X,
} from "lucide-react";
import ConfirmationDialog from "../components/ConfirmationDialog";
import DashboardLayout from "../components/DashboardLayout";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import ImageViewer, { ImageStageItem } from "../components/ImageViewer";
import LoadingSkeleton from "../components/LoadingSkeleton";
import MetricCard from "../components/MetricCard";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import Toast, { ToastTone } from "../components/Toast";
import {
  CnnPredictionResult,
  SoilImage,
  SoilRecord,
  VisualAnalysisResult,
  soilImageFileUrl,
  soilImagesApi,
  soilRecordsApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";

function formatShortDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

type GalleryFilter = "all" | "linked" | "unlinked" | "segmented";

export default function ImagesPage() {
  const { tx, txf } = useI18n();
  const [images, setImages] = useState<SoilImage[]>([]);
  const [recordsById, setRecordsById] = useState<Record<number, SoilRecord>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<GalleryFilter>("all");

  // Detailed inspector modal
  const [selectedImage, setSelectedImage] = useState<SoilImage | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [visualDetail, setVisualDetail] = useState<VisualAnalysisResult["analysis"] | null>(null);
  const [cnnDetail, setCnnDetail] = useState<CnnPredictionResult | null>(null);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<SoilImage | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<number, boolean>>({});

  const loadGallery = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const [imgs, recs] = await Promise.all([
        soilImagesApi.list(),
        soilRecordsApi.list().catch(() => []),
      ]);
      const recMap: Record<number, SoilRecord> = {};
      recs.forEach((r) => {
        recMap[r.id] = r;
      });
      setImages(imgs);
      setRecordsById(recMap);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx("Failed to load your farm photo gallery.", { hi: "आपकी फ़ोटो गैलरी लोड नहीं हो सकी।" }),
      );
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadGallery(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadGallery]);

  const displayNameForImage = useCallback(
    (img: SoilImage): string => {
      const linked = img.soil_id ? recordsById[img.soil_id] : null;
      if (linked?.farm_field) return linked.farm_field;
      if (linked?.sample_code) return linked.sample_code;
      return tx("Field Soil Photo", { hi: "खेत की मिट्टी फ़ोटो", kn: "ಹೊಲದ ಮಣ್ಣಿನ ಚಿತ್ರ", ta: "வயல் மண் படம்" });
    },
    [recordsById, tx],
  );

  const filteredImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return images.filter((img) => {
      const linkedRec = img.soil_id ? recordsById[img.soil_id] : null;
      if (filterMode === "linked" && !img.soil_id) return false;
      if (filterMode === "unlinked" && Boolean(img.soil_id)) return false;
      if (filterMode === "segmented" && !img.has_segmented) return false;
      if (q) {
        const matchesSample = (linkedRec?.sample_code || "").toLowerCase().includes(q);
        const matchesField = (linkedRec?.farm_field || "").toLowerCase().includes(q);
        const matchesDate = formatShortDate(img.uploaded_at).toLowerCase().includes(q);
        if (!matchesSample && !matchesField && !matchesDate) return false;
      }
      return true;
    });
  }, [images, recordsById, searchQuery, filterMode]);

  const openInspector = async (img: SoilImage) => {
    setSelectedImage(img);
    setDetailLoading(true);
    setVisualDetail(null);
    setCnnDetail(null);
    try {
      const [visRes, cnnRes] = await Promise.all([
        soilImagesApi.visualAnalysis(img.image_id).catch(() => null),
        soilImagesApi.cnnPredict(img.image_id).catch(() => null),
      ]);
      setVisualDetail(visRes?.analysis ?? null);
      setCnnDetail(cnnRes);
    } finally {
      setDetailLoading(false);
    }
  };

  const selectedIndex = useMemo(
    () => (selectedImage ? filteredImages.findIndex((i) => i.image_id === selectedImage.image_id) : -1),
    [selectedImage, filteredImages],
  );

  const selectedStages: ImageStageItem[] = useMemo(() => {
    if (!selectedImage) return [];
    const stages: ImageStageItem[] = [
      {
        id: "original",
        label: tx("Original Photo", { hi: "मूल फ़ोटो" }),
        src: soilImageFileUrl(selectedImage.image_id, "original"),
        shows: tx("Original soil photo taken in the field.", {
          hi: "खेत में ली गई मूल मिट्टी की फ़ोटो।",
        }),
        doesNotProve: tx("A photograph alone cannot measure chemical laboratory nutrients.", {
          hi: "केवल फ़ोटो प्रयोगशाला रासायनिक मान नहीं मापती।",
        }),
      },
    ];

    if (selectedImage.has_corrected) {
      stages.push({
        id: "corrected",
        label: tx("Lighting Balanced", { hi: "रोशनी संतुलित" }),
        src: soilImageFileUrl(selectedImage.image_id, "corrected"),
        shows: tx("Automatic lighting & soil focus adjustment reducing glare.", {
          hi: "तेज़ धूप कम करने के लिए स्वचालित रोशनी संतुलन।",
        }),
        doesNotProve: tx("Helps inspect colour evenly; not a soil chemistry test.", {
          hi: "यह दृश्य स्पष्टता सुधारता है, प्रयोगशाला परीक्षण नहीं।",
        }),
      });
    }

    if (selectedImage.has_segmented) {
      stages.push({
        id: "segmented",
        label: tx("Soil Focus View", { hi: "मिट्टी मुख्य दृश्य" }),
        src: soilImageFileUrl(selectedImage.image_id, "segmented"),
        shows: tx("Separates the soil grains cleanly from background clutter.", {
          hi: "पृष्ठभूमि से अलग की गई मिट्टी की सतह।",
        }),
        doesNotProve: tx("Inspects visible topsoil rather than deeper roots.", {
          hi: "केवल ऊपरी सतह दिखाता है।",
        }),
      });
    }

    stages.push({
      id: "saliency",
      label: tx("Humus & Texture View", { hi: "ह्यूमस और बनावट" }),
      src: soilImagesApi.explainHeatmapUrl(selectedImage.image_id),
      shows: tx("Highlights dark organic humus zones and surface texture.", {
        hi: "गहरे जैविक ह्यूमस और सतही बनावट को दर्शाता है।",
      }),
      doesNotProve: tx("Reflects colour & grain contrast, not nitrogen concentration.", {
        hi: "यह रंग और बनावट दर्शाता है, नाइट्रोजन मात्रा नहीं।",
      }),
    });

    if (cnnDetail?.available) {
      stages.push({
        id: "gradcam",
        label: tx("Soil Focus Map", { hi: "मृदा फ़ोकस मानचित्र" }),
        src: soilImagesApi.gradcamUrl(selectedImage.image_id),
        badge: tx("AI Soil Texture Scan", { hi: "AI बनावट स्कैन" }),
        shows: tx("Warm highlights show which areas shaped the soil texture check.", {
          hi: "नारंगी/लाल हिस्से मॉडल के ध्यान क्षेत्र दर्शाते हैं।",
        }),
        doesNotProve: tx("Explains grain texture focus, not chemical soil fertility.", {
          hi: "कण आकार पर ध्यान दिखाता है, रासायनिक उर्वरता नहीं।",
        }),
      });
    }

    return stages;
  }, [selectedImage, cnnDetail, tx]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await soilImagesApi.remove(deleteTarget.image_id);
      setImages((prev) => prev.filter((i) => i.image_id !== deleteTarget.image_id));
      if (selectedImage?.image_id === deleteTarget.image_id) {
        setSelectedImage(null);
      }
      setDeleteTarget(null);
      setToast({
        message: tx("Photo removed from gallery.", { hi: "फ़ोटो गैलरी से हटाई गई।" }),
        tone: "success",
      });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : tx("Failed to remove photo.", { hi: "फ़ोटो हटाने में समस्या।" }),
        tone: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout title={tx("Photo Gallery", { hi: "फ़ोटो गैलरी", kn: "ಚಿತ್ರ ಗ್ಯಾಲರಿ", ta: "புகைப்படத் தொகுப்பு" })}>
      <div className="space-y-6">
        <PageHeader
          eyebrow={tx("Field Photos", { hi: "खेत की तस्वीरें" })}
          title={tx("Photo Gallery", { hi: "फ़ोटो गैलरी" })}
          subtitle={tx("Browse soil photos by field and date, and tap any photo to view Smart Photo Soil Check insights.", {
            hi: "खेत और तारीख के अनुसार अपनी मिट्टी की तस्वीरें देखें और स्मार्ट फ़ोटो जांच खोलें।",
          })}
          actions={
            <Link
              href="/analysis?tab=photo"
              className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs sm:text-sm font-semibold"
            >
              <Camera className="w-4 h-4 text-[#C5A66A]" />
              <span>{tx("Add Field Photo", { hi: "नई फ़ोटो जांचें" })}</span>
            </Link>
          }
        />

        {error && <ErrorState message={error} onRetry={() => void loadGallery()} />}

        {loading ? (
          <LoadingSkeleton variant="gallery" />
        ) : images.length === 0 ? (
          <EmptyState
            icon={<ImageIcon className="w-7 h-7" />}
            title={tx("No field photos yet", { hi: "अभी कोई फ़ोटो नहीं है" })}
            description={tx("Take or upload a field soil photo during a Soil Check to inspect grain texture and colour clarity.", {
              hi: "मिट्टी की बनावट और रंग देखने के लिए जांच के दौरान एक खेत फ़ोटो जोड़ें।",
            })}
            actionLabel={tx("Take a Photo Check", { hi: "फ़ोटो जांच शुरू करें" })}
            actionHref="/analysis?tab=photo"
            secondaryLabel={tx("Full Soil Check", { hi: "पूर्ण मृदा जांच" })}
            secondaryHref="/analysis"
          />
        ) : (
          <div className="space-y-6">
            {/* Gallery KPI Row */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <MetricCard
                accent="forest"
                label={tx("Field Photos", { hi: "कुल तस्वीरें" })}
                value={images.length}
                unit={tx("photos", { hi: "फ़ोटो" })}
                icon={<ImageIcon className="w-4 h-4" />}
              />
              <MetricCard
                label={tx("Linked to Lab Reports", { hi: "रिपोर्ट से जुड़ी" })}
                value={images.filter((i) => Boolean(i.soil_id)).length}
                unit={tx("reports", { hi: "रिपोर्ट" })}
                icon={<Microscope className="w-4 h-4" />}
              />
              <MetricCard
                accent="gold"
                label={tx("Smart Photo Soil Checks", { hi: "तैयार फ़ोटो जांच" })}
                value={images.filter((i) => Boolean(i.has_segmented || i.has_corrected)).length}
                unit={tx("ready", { hi: "तैयार" })}
                icon={<Camera className="w-4 h-4" />}
              />
            </section>

            {/* Search & Filters */}
            <section className="ss-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#7D8C82] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tx("Search by field name, Sample ID, or date...", { hi: "खेत नाम, नमूना आईडी या तारीख खोजें..." })}
                  className="ss-input pl-9"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C5A66A] mr-1">
                  <Filter className="w-3.5 h-3.5" />
                </span>
                {(
                  [
                    { id: "all", label: tx("All Photos", { hi: "सभी फ़ोटो" }) },
                    { id: "linked", label: tx("Linked to Report", { hi: "रिपोर्ट सहित" }) },
                    { id: "segmented", label: tx("Lighting Adjusted", { hi: "संतुलित दृश्य" }) },
                    { id: "unlinked", label: tx("Quick Photos", { hi: "स्वतंत्र फ़ोटो" }) },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilterMode(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      filterMode === item.id
                        ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45"
                        : "bg-[#17241C] text-[#9BA99F] border-[#29372D] hover:text-[#E8EEE8]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Clean Uniform Photo Grid */}
            {filteredImages.length === 0 ? (
              <div className="ss-card p-8 text-center text-sm text-[#9BA99F]">
                {tx("No field photos match your filter.", { hi: "इस फ़िल्टर से कोई फ़ोटो नहीं मिली।" })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {filteredImages.map((img) => {
                  const linked = img.soil_id ? recordsById[img.soil_id] : null;
                  const cardTitle = displayNameForImage(img);
                  const dateText = formatShortDate(img.uploaded_at);
                  return (
                    <article
                      key={img.image_id}
                      className="ss-card ss-card-interactive overflow-hidden flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => void openInspector(img)}
                        className="relative aspect-[4/3] w-full bg-[#090E0B] overflow-hidden group text-left"
                      >
                        {brokenIds[img.image_id] ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#0D1410] text-[#7D8C82] px-4 text-center">
                            <ImageIcon className="w-8 h-8 text-[#46564C]" />
                            <span className="text-[11px] font-medium">
                              {tx("Preview unavailable after server restart", { hi: "सर्वर रीस्टार्ट के बाद पूर्वावलोकन अनुपलब्ध" })}
                            </span>
                          </div>
                        ) : (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={soilImageFileUrl(img.image_id, "original")}
                            alt={cardTitle}
                            onError={() => setBrokenIds((prev) => ({ ...prev, [img.image_id]: true }))}
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                          />
                        )}
                        <div className="absolute inset-x-0 top-0 p-2.5 flex items-center justify-between gap-1.5">
                          <span className="px-2.5 py-0.5 rounded-md bg-[#090E0B]/85 border border-[#29372D] text-[#E8EEE8] text-[11px] font-semibold backdrop-blur-xs truncate max-w-[65%]">
                            {linked?.farm_field || linked?.sample_code || tx("Field Photo", { hi: "खेत फ़ोटो" })}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-[#111B15]/90 border border-[#29372D] text-[#C5A66A] text-[10px] font-semibold tabular-nums shrink-0">
                            {dateText}
                          </span>
                        </div>
                        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111B15]/90 border border-[#29372D] text-[#E8EEE8] text-[11px] font-semibold shadow-xs opacity-95 group-hover:opacity-100">
                          <Eye className="w-3.5 h-3.5 text-[#C5A66A]" />
                          <span>{tx("View", { hi: "देखें" })}</span>
                        </span>
                      </button>

                      <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-[#E8EEE8] truncate">{cardTitle}</p>
                          <div className="flex items-center justify-between gap-2 text-xs text-[#9BA99F]">
                            <span className="font-mono text-[11px] tabular-nums truncate">
                              {linked?.sample_code || dateText}
                            </span>
                            <StatusBadge label={tx("Ready", { hi: "तैयार" })} tone="optimal" />
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-[#29372D] flex items-center justify-between gap-2">
                          {linked ? (
                            <Link
                              href="/records"
                              className="text-xs font-semibold text-[#25A56A] hover:text-[#6BD49E]"
                            >
                              {tx("Open Soil Report →", { hi: "मृदा रिपोर्ट देखें →" })}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void openInspector(img)}
                              className="text-xs font-semibold text-[#25A56A] hover:text-[#6BD49E]"
                            >
                              {tx("Open Photo Check →", { hi: "फ़ोटो जांच खोलें →" })}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(img)}
                            title={tx("Delete Photo", { hi: "फ़ोटो हटाएं" })}
                            aria-label={`Delete ${cardTitle}`}
                            className="p-1.5 rounded-lg hover:bg-[#2D1416] text-[#E58A8A] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sequential Photo Inspector Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 z-50 bg-[#050806]/82 backdrop-blur-sm overflow-y-auto p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Smart Photo Soil Check inspection"
        >
          <div className="max-w-5xl mx-auto bg-[#090E0B] rounded-2xl border border-[#29372D] shadow-2xl p-4 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#29372D] pb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
                  Smart Photo Soil Check
                </p>
                <h2 className="text-lg font-semibold text-[#E8EEE8] truncate">
                  {displayNameForImage(selectedImage)}
                </h2>
                <p className="text-xs text-[#9BA99F] mt-0.5 tabular-nums">
                  {formatShortDate(selectedImage.uploaded_at)}
                  {selectedImage.soil_id && recordsById[selectedImage.soil_id]
                    ? ` · ${recordsById[selectedImage.soil_id].sample_code}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedImage(null)}
                aria-label="Close detail view"
                className="w-9 h-9 rounded-lg bg-[#17241C] border border-[#29372D] flex items-center justify-center text-[#E8EEE8] hover:bg-[#1E2E24] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading ? (
              <LoadingSkeleton variant="form" />
            ) : (
              <div className="space-y-5">
                <div className="ss-card p-5">
                  <ImageViewer
                    stages={selectedStages}
                    hasPrevItem={selectedIndex > 0}
                    hasNextItem={selectedIndex >= 0 && selectedIndex < filteredImages.length - 1}
                    onPrevItem={() => {
                      if (selectedIndex > 0) void openInspector(filteredImages[selectedIndex - 1]);
                    }}
                    onNextItem={() => {
                      if (selectedIndex >= 0 && selectedIndex < filteredImages.length - 1) {
                        void openInspector(filteredImages[selectedIndex + 1]);
                      }
                    }}
                  />
                </div>

                {(cnnDetail || visualDetail) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {cnnDetail?.available && cnnDetail.prediction && (
                      <div className="ss-card p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A66A]">
                            AI Soil Texture Scan
                          </span>
                          <StatusBadge label="SoilSense AI" tone="ml" />
                        </div>
                        <p className="text-xl font-bold text-[#E8EEE8]">{cnnDetail.prediction}</p>
                        {typeof cnnDetail.confidence === "number" && (
                          <p className="text-xs text-[#9BA99F] tabular-nums">
                            Confidence:{" "}
                            <strong className="text-[#E8EEE8]">
                              {Math.round(cnnDetail.confidence * 100)}%
                            </strong>
                          </p>
                        )}
                      </div>
                    )}

                    {visualDetail && (
                      <div className="ss-card p-5 space-y-2.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A66A]">
                          Surface & Colour Notes
                        </span>
                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div className="rounded-lg bg-[#17241C] border border-[#29372D] p-2.5">
                            <p className="text-[#9BA99F]">Soil Texture</p>
                            <p className="font-semibold text-[#E8EEE8] mt-0.5">
                              {visualDetail.texture.estimated_class}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#17241C] border border-[#29372D] p-2.5">
                            <p className="text-[#9BA99F]">Humus Sign</p>
                            <p className="font-semibold text-[#E8EEE8] mt-0.5">
                              {visualDetail.soil_tone.organic_matter_visual_indicator}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#17241C] border border-[#29372D] p-2.5">
                            <p className="text-[#9BA99F]">Lighting</p>
                            <p className="font-semibold text-[#E8EEE8] mt-0.5">
                              {visualDetail.texture.illumination}
                            </p>
                          </div>
                          <div className="rounded-lg bg-[#17241C] border border-[#29372D] p-2.5">
                            <p className="text-[#9BA99F]">Soil Colour</p>
                            <p className="font-mono font-semibold text-[#E8EEE8] mt-0.5 flex items-center gap-1.5">
                              <span
                                className="w-3 h-3 rounded-full border border-[#E8EEE8]/25"
                                style={{ backgroundColor: visualDetail.dominant_color_hex }}
                              />
                              {visualDetail.dominant_color_hex}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <details className="ss-card px-5 py-3.5 group">
                  <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-[#9BA99F] hover:text-[#E8EEE8]">
                    <span>{tx("Technical Details (For Agronomists)", { hi: "तकनीकी विवरण (कृषि विशेषज्ञों के लिए)" })}</span>
                    <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="text-xs text-[#9BA99F] mt-2 leading-relaxed">
                    File: {selectedImage.original_filename || selectedImage.filename} ·{" "}
                    {selectedImage.width && selectedImage.height
                      ? `${selectedImage.width}×${selectedImage.height}px · `
                      : ""}
                    {cnnDetail?.backbone || "ResNet-18"} physical grain classifier + OpenCV HSV colour/texture pipeline.
                  </p>
                </details>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={tx("Delete Field Photo?", { hi: "खेत की फ़ोटो हटाएं?" })}
        description={
          deleteTarget
            ? txf('Permanently remove "{name}" from your gallery?', {
                name: displayNameForImage(deleteTarget),
              })
            : ""
        }
        confirmLabel={tx("Delete Photo", { hi: "फ़ोटो हटाएं" })}
        cancelLabel={tx("Cancel", { hi: "रद्द करें" })}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={() => setToast(null)} />
    </DashboardLayout>
  );
}
