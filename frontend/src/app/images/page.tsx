"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  ChevronRight,
  Images,
  Maximize2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import {
  CnnPredictionResult,
  SoilImage,
  VisualAnalysisResult,
  soilImageFileUrl,
  soilImagesApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";

function SoilImageCard({
  image,
  onInspect,
  onDelete,
}: {
  image: SoilImage;
  onInspect: (image: SoilImage) => void;
  onDelete: (image: SoilImage) => void;
}) {
  const { lang, tx } = useI18n();
  const [variant, setVariant] = useState<"processed" | "original">("processed");
  const [failed, setFailed] = useState(false);

  function handleError() {
    if (variant === "processed") {
      setVariant("original");
    } else {
      setFailed(true);
    }
  }

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm hover:shadow-md transition-all">
      {/* Thumbnail Container */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        {failed ? (
          <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs font-semibold text-slate-400">
            Stored Image File Unavailable
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={soilImageFileUrl(image.image_id, variant)}
            alt={image.original_filename || "Soil sample"}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            onError={handleError}
          />
        )}

        {/* Hover Quick View Trigger */}
        <div className="absolute inset-0 flex items-center justify-center bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-2xs">
          <button
            type="button"
            onClick={() => onInspect(image)}
            className="flex items-center gap-1.5 rounded-xl bg-white/95 px-3.5 py-2 text-xs font-bold text-slate-900 shadow-md hover:bg-white"
          >
            <Maximize2 size={14} />
            <span>{tx("Inspect & Compare")}</span>
          </button>
        </div>

        {/* Status Badge */}
        <span className="absolute left-3 top-3 rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
          #{image.image_id} · {image.segmentation_status === "grabcut_segmented" ? tx("Segmented") : image.segmentation_status === "fallback_corrected" ? tx("Fallback") : "224x224"}
        </span>

        {/* Delete button */}
        <button
          type="button"
          onClick={() => onDelete(image)}
          className="absolute right-3 top-3 rounded-lg bg-white/90 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 shadow-sm transition-colors"
          title="Delete image"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* Card Metadata */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <h4 className="truncate text-sm font-bold text-slate-800">
            {image.original_filename || image.filename}
          </h4>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
            <span>
              {image.soil_id ? (
                <Link
                  href={`/records?view=${image.soil_id}`}
                  className="font-bold text-emerald-700 hover:underline"
                >
                  Record #{image.soil_id}
                </Link>
              ) : (
                tx("Unassigned record")
              )}
            </span>
            <span className="capitalize">{image.processing_status || "Processed"}</span>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400">
          <span>
            {new Date(image.uploaded_at).toLocaleDateString(lang === "en" ? "en-IN" : lang, {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </span>
          <button
            type="button"
            onClick={() => onInspect(image)}
            className="font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-0.5"
          >
            <span>{tx("CV Analysis")}</span>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function ImagesPage() {
  const { tx, translateTerm } = useI18n();
  const [images, setImages] = useState<SoilImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [inspectingImage, setInspectingImage] = useState<SoilImage | null>(null);
  const [visualAnalysis, setVisualAnalysis] = useState<VisualAnalysisResult | null>(null);
  const [cnnPrediction, setCnnPrediction] = useState<CnnPredictionResult | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [inspectVariant, setInspectVariant] = useState<"compare-all" | "original" | "corrected" | "segmented" | "heatmap" | "gradcam">("compare-all");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setImages(await soilImagesApi.list());
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load soil images.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    soilImagesApi
      .list()
      .then((data) => {
        if (active) setImages(data);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load soil images.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Inspect modal handler
  async function handleInspect(image: SoilImage) {
    setInspectingImage(image);
    setLoadingAnalysis(true);
    setVisualAnalysis(null);
    setCnnPrediction(null);
    try {
      const [data, cnn] = await Promise.all([
        soilImagesApi.visualAnalysis(image.image_id),
        soilImagesApi.cnnPredict(image.image_id).catch(() => null),
      ]);
      setVisualAnalysis(data);
      setCnnPrediction(cnn);
    } catch {
      // Image analysis failed or file missing
      setVisualAnalysis(null);
      setCnnPrediction(null);
    } finally {
      setLoadingAnalysis(false);
    }
  }

  async function handleDelete(image: SoilImage) {
    if (
      !window.confirm(
        `Delete image #${image.image_id} (${image.original_filename || image.filename})? Physical storage files will also be removed.`,
      )
    )
      return;
    try {
      await soilImagesApi.remove(image.image_id);
      if (inspectingImage?.image_id === image.image_id) {
        setInspectingImage(null);
      }
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to delete image.",
      );
    }
  }

  const filteredImages = images.filter((img) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      String(img.image_id).includes(term) ||
      (img.original_filename || img.filename).toLowerCase().includes(term)
    );
  });

  return (
    <DashboardLayout>
      {/* Top Banner */}
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <Camera size={12} /> {tx("Computer Vision Telemetry")}
          </span>
          <h2 className="mt-2 text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            {tx("Soil Vision Gallery")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {tx("Preprocessed 224x224 soil image tensors and visual inspection tools")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 transition-all disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>{tx("Sync")}</span>
          </button>

          <Link
            href="/analysis"
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 transition-all"
          >
            <Camera size={15} />
            <span>{tx("Upload Capture")}</span>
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
            <p className="font-bold">Notice</p>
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

      {/* Search Input */}
      <div className="mb-6 w-full max-w-sm">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tx("Search by sample code, farm field, or image ID...")}
            className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 shadow-2xs"
          />
        </div>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="py-24 text-center">
          <RefreshCw size={28} className="mx-auto text-emerald-600 animate-spin" />
          <p className="mt-3 text-sm font-semibold text-slate-600">
            {tx("Checking...")}
          </p>
        </div>
      ) : filteredImages.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white py-24 text-center shadow-sm">
          <Images size={36} className="mx-auto text-slate-300" />
          <h4 className="mt-3 text-base font-bold text-slate-800">
            {search ? tx("No records match your query") : tx("No Soil Captures Uploaded Yet")}
          </h4>
          <p className="mt-1 text-xs text-slate-400 max-w-xs mx-auto">
            {tx("Upload Soil Photograph")}
          </p>
          <Link
            href="/analysis"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
          >
            <Camera size={14} />
            <span>{tx("Upload Capture")}</span>
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredImages.map((image) => (
            <SoilImageCard
              key={image.image_id}
              image={image}
              onInspect={handleInspect}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Image Inspector & Computer Vision Analysis Modal */}
      {inspectingImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white shadow-2xl border border-slate-200">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  {tx("Soil Vision Telemetry & Inspection")}
                </span>
                <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  {inspectingImage.original_filename || inspectingImage.filename}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectingImage(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Display Mode Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
                  {(["compare-all", "original", "corrected", "segmented", "heatmap", "gradcam"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setInspectVariant(mode)}
                      className={`rounded-lg px-3 py-1.5 capitalize transition-all ${
                        inspectVariant === mode
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {mode === "heatmap"
                        ? "Saliency Map"
                        : mode === "gradcam"
                        ? "CNN Grad-CAM"
                        : mode.replace("-", " ")}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                    Status: {inspectingImage.processing_status || "processed"} ({inspectingImage.segmentation_status || "processed"})
                  </span>
                  <a
                    href={soilImageFileUrl(inspectingImage.image_id, "original")}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-emerald-700 hover:underline"
                  >
                    Download Original &rarr;
                  </a>
                </div>
              </div>

              {/* Image Viewport */}
              {inspectVariant === "compare-all" ? (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-600 block">
                      {tx("1. Original Capture")}
                    </span>
                    <div className="aspect-[4/3] rounded-2xl bg-black overflow-hidden border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={soilImageFileUrl(inspectingImage.image_id, "original")}
                        alt="Original"
                        className="h-full w-full object-contain"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-600 block">
                      {tx("2. Color Corrected (224x224)")}
                    </span>
                    <div className="aspect-[4/3] rounded-2xl bg-slate-900 overflow-hidden border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={soilImageFileUrl(inspectingImage.image_id, "corrected")}
                        alt="Color Corrected"
                        className="h-full w-full object-contain"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-600 block">
                      {tx("3. GrabCut Segmented")}
                    </span>
                    <div className="aspect-[4/3] rounded-2xl bg-slate-100 overflow-hidden border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={soilImageFileUrl(inspectingImage.image_id, "segmented")}
                        alt="GrabCut Segmented"
                        className="h-full w-full object-contain"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="aspect-[16/9] w-full rounded-2xl bg-black overflow-hidden border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      inspectVariant === "heatmap"
                        ? soilImagesApi.explainHeatmapUrl(inspectingImage.image_id)
                        : inspectVariant === "gradcam"
                        ? soilImagesApi.gradcamUrl(inspectingImage.image_id)
                        : soilImageFileUrl(inspectingImage.image_id, inspectVariant)
                    }
                    alt="Inspect focus"
                    className="h-full w-full object-contain"
                  />
                </div>
              )}

              {/* Computer Vision Analysis Breakdown */}
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/60 pb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Sparkles size={14} className="text-emerald-600" />
                    {tx("OpenCV Color & Texture Feature Extraction")}
                  </h4>
                  {loadingAnalysis && (
                    <span className="text-xs font-bold text-emerald-600 animate-pulse">
                      Processing OpenCV filters...
                    </span>
                  )}
                </div>

                {visualAnalysis ? (
                  <div className="grid gap-4 sm:grid-cols-3">
                    {/* Color Swatch Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block">
                        {tx("Dominant Soil Tone")}
                      </span>
                      <div className="mt-3 flex items-center gap-3">
                        <div
                          className="h-10 w-10 rounded-xl border border-slate-300 shadow-inner"
                          style={{
                            backgroundColor:
                              visualAnalysis.analysis.dominant_color_hex,
                          }}
                        />
                        <div>
                          <p className="font-mono text-xs font-bold text-slate-800">
                            {visualAnalysis.analysis.dominant_color_hex.toUpperCase()}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            RGB: {visualAnalysis.analysis.mean_rgb.r},{" "}
                            {visualAnalysis.analysis.mean_rgb.g},{" "}
                            {visualAnalysis.analysis.mean_rgb.b}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Soil Texture Estimation Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block">
                        {tx("Estimated Physical Texture")}
                      </span>
                      <p className="mt-2 text-sm font-extrabold text-emerald-800">
                        {translateTerm(visualAnalysis.analysis.texture.estimated_class)}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">
                        {visualAnalysis.analysis.texture.description}
                      </p>
                    </div>

                    {/* Image Quality & Lighting */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block">
                        {tx("Lighting & Sharpness")}
                      </span>
                      <div className="mt-2 space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Sharpness:</span>
                          <span className="font-bold text-slate-800">
                            {visualAnalysis.analysis.texture.sharpness_score} / 100
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Illumination:</span>
                          <span className="font-bold text-emerald-700">
                            {visualAnalysis.analysis.texture.illumination}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Darkness / Humus:</span>
                          <span className="font-bold text-slate-800">
                            {visualAnalysis.analysis.soil_tone.darkness_index}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {cnnPrediction && (
                      <div className="sm:col-span-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-indigo-800 uppercase tracking-wide">
                            {tx("PyTorch CNN Physical Soil Grading")} ({cnnPrediction.backbone || "resnet18"})
                          </span>
                          <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                            {cnnPrediction.available
                              ? `${translateTerm(cnnPrediction.prediction)} (${Math.round((cnnPrediction.confidence || 0) * 100)}%)`
                              : cnnPrediction.status}
                          </span>
                        </div>
                        {cnnPrediction.probabilities && (
                          <div className="mt-3 grid gap-2 sm:grid-cols-3">
                            {Object.entries(cnnPrediction.probabilities).map(([cls, prob]) => (
                              <div key={cls} className="rounded-lg bg-white p-2 border border-indigo-100 text-xs">
                                <div className="flex justify-between font-semibold text-slate-700">
                                  <span className="truncate">{translateTerm(cls)}</span>
                                  <span>{Math.round(prob * 100)}%</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : !loadingAnalysis ? (
                  <p className="text-xs text-slate-500">
                    Image file was not found on local storage or visual features could not be extracted.
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
