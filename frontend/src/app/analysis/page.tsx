"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  FlaskConical,
  HelpCircle,
  Leaf,
  Save,
  Scale,
  Sparkles,
  Square,
  UploadCloud,
  Volume2,
  X,
} from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import CameraCapture from "../components/CameraCapture";
import {
  FullAssessmentResult,
  ImageScreenResult,
  MlExplanationResponse,
  MlModelStatus,
  MlPredictionResponse,
  SoilAdvisory,
  advisoryApi,
  assessmentsApi,
  mlApi,
  soilImagesApi,
  soilRecordsApi,
} from "../lib/api";
import { LANGUAGE_NAMES, useI18n } from "../lib/i18n";
import { parseSoilHealthCardText } from "../lib/shcParser";

const presets = [
  {
    name: "Balanced Alluvial Loam",
    desc: "Optimal agricultural baseline",
    values: {
      sample_code: "ALLUV-01",
      farm_field: "North Valley Field #4",
      nitrogen: "140",
      phosphorus: "45",
      potassium: "110",
      ph: "6.8",
      organic_matter: "3.5",
      moisture: "24",
    },
  },
  {
    name: "Acidic Red Laterite",
    desc: "Low pH, requires lime & P",
    values: {
      sample_code: "RED-LATER-02",
      farm_field: "Hillside Terrace B",
      nitrogen: "65",
      phosphorus: "16",
      potassium: "55",
      ph: "5.1",
      organic_matter: "1.2",
      moisture: "15",
    },
  },
  {
    name: "Alkaline Black Vertisol",
    desc: "High K & clay, needs gypsum",
    values: {
      sample_code: "VERT-BLK-03",
      farm_field: "Southern Cotton Block",
      nitrogen: "95",
      phosphorus: "32",
      potassium: "190",
      ph: "8.3",
      organic_matter: "2.1",
      moisture: "32",
    },
  },
];

const initialValues = {
  sample_code: "",
  farm_field: "",
  nitrogen: "",
  phosphorus: "",
  potassium: "",
  ph: "",
  organic_matter: "",
  moisture: "",
};

function generatePresetCode(base: string): string {
  return `${base}-${Math.floor(100 + Math.random() * 900)}`;
}

export default function AnalysisPage() {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [successRecordId, setSuccessRecordId] = useState<number | null>(null);
  const [savedFusion, setSavedFusion] = useState<FullAssessmentResult | null>(null);
  const [diagnosticMode, setDiagnosticMode] = useState<"full" | "photo_only">("full");
  const [shcOpen, setShcOpen] = useState(false);
  const [shcText, setShcText] = useState("");
  const [shcNotice, setShcNotice] = useState("");
  const [screeningPhoto, setScreeningPhoto] = useState(false);
  const [photoScreenTarget, setPhotoScreenTarget] = useState<"soil" | "foliar">("soil");
  const [photoScreenResult, setPhotoScreenResult] = useState<ImageScreenResult | null>(null);

  // Live AI diagnostic preview state (Rule-based vs ML Classifier kept strictly separate)
  const { lang, t, tx, translateTerm } = useI18n();
  const [liveAdvisory, setLiveAdvisory] = useState<SoilAdvisory | null>(null);
  const [mlStatus, setMlStatus] = useState<MlModelStatus | null>(null);
  const [mlPrediction, setMlPrediction] = useState<MlPredictionResponse | null>(null);
  const [mlExplanation, setMlExplanation] = useState<MlExplanationResponse | null>(null);
  const [cropSeasonFilter, setCropSeasonFilter] = useState<"all" | "kharif" | "rabi" | "year-round">("all");
  const [evaluating, setEvaluating] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    mlApi.status()
      .then((res) => {
        if (active) setMlStatus(res);
      })
      .catch(() => {
        if (active) setMlStatus(null);
      });
    return () => {
      active = false;
    };
  }, []);

  // Revoke object URL on unmount or file change
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  // Debounced live evaluation whenever numeric inputs change
  useEffect(() => {
    const n = parseFloat(values.nitrogen);
    const p = parseFloat(values.phosphorus);
    const k = parseFloat(values.potassium);
    const ph = parseFloat(values.ph);
    const om = parseFloat(values.organic_matter);
    const m = parseFloat(values.moisture);

    if (
      !isNaN(n) &&
      !isNaN(p) &&
      !isNaN(k) &&
      !isNaN(ph) &&
      !isNaN(om) &&
      !isNaN(m) &&
      ph >= 0 &&
      ph <= 14 &&
      om >= 0 &&
      m >= 0
    ) {
      const timer = setTimeout(() => {
        setEvaluating(true);
        Promise.allSettled([
          soilRecordsApi.evaluate({
            sample_code: values.sample_code || "PREVIEW",
            farm_field: values.farm_field || null,
            nitrogen: n,
            phosphorus: p,
            potassium: k,
            ph: ph,
            organic_matter: om,
            moisture: m,
          }),
          mlApi.predictNutrientDeficiency({
            nitrogen: n,
            phosphorus: p,
            potassium: k,
            ph: ph,
            organic_matter: om,
            moisture: m,
          }),
          mlApi.explain({
            nitrogen: n,
            phosphorus: p,
            potassium: k,
            ph: ph,
            organic_matter: om,
            moisture: m,
          }),
        ])
          .then(([ruleRes, mlRes, expRes]) => {
            if (ruleRes.status === "fulfilled") setLiveAdvisory(ruleRes.value);
            if (mlRes.status === "fulfilled") setMlPrediction(mlRes.value);
            if (expRes.status === "fulfilled") setMlExplanation(expRes.value);
          })
          .finally(() => {
            setEvaluating(false);
          });
      }, 400);

      return () => clearTimeout(timer);
    } else {
      const clearTimer = setTimeout(() => {
        setLiveAdvisory(null);
        setMlPrediction(null);
        setMlExplanation(null);
      }, 0);
      return () => clearTimeout(clearTimer);
    }
  }, [values]);

  function handleFileSelection(selected?: File) {
    if (!selected) return;
    setMessage("");
    setPhotoScreenResult(null);
    if (!["image/jpeg", "image/png"].includes(selected.type)) {
      setMessage("Please select a JPEG or PNG image.");
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setMessage("Image size must not exceed 10 MB.");
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setCameraOpen(false);
  }

  function applySoilCardText(raw: string) {
    const parsed = parseSoilHealthCardText(raw);
    if (parsed.extractedFields.length === 0) {
      setMessage("Could not recognize soil metrics in that text. Check labels like Sample ID, N, P, K, pH, OC/OM, and Moisture.");
      return;
    }
    setValues((prev) => ({
      ...prev,
      sample_code: parsed.sample_code ?? (prev.sample_code || generatePresetCode("SHC")),
      farm_field: parsed.farm_field ?? prev.farm_field,
      nitrogen: parsed.nitrogen ?? prev.nitrogen,
      phosphorus: parsed.phosphorus ?? prev.phosphorus,
      potassium: parsed.potassium ?? prev.potassium,
      ph: parsed.ph ?? prev.ph,
      organic_matter: parsed.organic_matter ?? prev.organic_matter,
      moisture: parsed.moisture ?? prev.moisture,
    }));
    const convSuffix = parsed.conversionsApplied.length > 0 ? ` (${parsed.conversionsApplied.join("; ")})` : "";
    setShcNotice(`Auto-filled ${parsed.extractedFields.join(", ")}${convSuffix}.`);
    setErrors({});
    setMessage("");
    setShcOpen(false);
  }

  async function runPhotoOnlyScreening() {
    if (!file) {
      setMessage(
        photoScreenTarget === "foliar"
          ? "Please capture or upload a JPEG/PNG crop leaf photo first."
          : "Please capture or upload a JPEG/PNG soil photo first.",
      );
      return;
    }
    setScreeningPhoto(true);
    setMessage("");
    setPhotoScreenResult(null);
    try {
      const res = await assessmentsApi.screenImage(file, photoScreenTarget);
      setPhotoScreenResult(res);
    } catch (cause) {
      setMessage(
        cause instanceof Error ? cause.message : "Photo-only screening failed.",
      );
    } finally {
      setScreeningPhoto(false);
    }
  }

  function applyPreset(presetValues: typeof initialValues) {
    setValues({
      ...presetValues,
      sample_code: generatePresetCode(presetValues.sample_code),
    });
    setErrors({});
    setMessage("");
    setSuccessRecordId(null);
  }

  function validate() {
    const nextErrors: Record<string, string> = {};
    if (values.sample_code.trim().length < 2) {
      nextErrors.sample_code = tx("Sample ID must be at least 2 characters.");
    }
    const numKeys = ["nitrogen", "phosphorus", "potassium", "ph", "organic_matter", "moisture"];
    numKeys.forEach((key) => {
      const v = values[key as keyof typeof values].trim();
      if (v === "") {
        nextErrors[key] = tx("Required field");
      } else {
        const num = Number(v);
        if (isNaN(num)) nextErrors[key] = tx("Must be a valid number");
        else if (num < 0) nextErrors[key] = tx("Cannot be negative");
      }
    });

    const phVal = Number(values.ph);
    if (!isNaN(phVal) && (phVal < 0 || phVal > 14)) {
      nextErrors.ph = tx("pH must be between 0 and 14");
    }

    const moistVal = Number(values.moisture);
    if (!isNaN(moistVal) && moistVal > 100) {
      nextErrors.moisture = tx("Moisture cannot exceed 100%");
    }

    const omVal = Number(values.organic_matter);
    if (!isNaN(omVal) && omVal > 100) {
      nextErrors.organic_matter = tx("Organic matter cannot exceed 100%");
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function stopVoice() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  async function speakAdvisory() {
    if (!liveAdvisory) return;
    if (speaking) {
      stopVoice();
      return;
    }
    setSpeaking(true);
    setVoiceNote("");
    try {
      const res = await advisoryApi.speak({
        nitrogen: Number(values.nitrogen),
        phosphorus: Number(values.phosphorus),
        potassium: Number(values.potassium),
        ph: Number(values.ph),
        organic_matter: Number(values.organic_matter),
        moisture: Number(values.moisture),
        language: lang,
      });
      if (res.provider === "sarvam_ai" && res.audio_base64) {
        const audio = new Audio(`data:${res.mime_type || "audio/wav"};base64,${res.audio_base64}`);
        audioRef.current = audio;
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        await audio.play();
        setVoiceNote(`Sarvam AI (${LANGUAGE_NAMES[lang]})`);
        return;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(res.text);
        utter.lang = res.language_code;
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
        setVoiceNote(`Browser speech fallback (${LANGUAGE_NAMES[lang]}) — Sarvam AI cloud key unavailable`);
        return;
      }
      setVoiceNote(res.text);
      setSpeaking(false);
    } catch {
      setSpeaking(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!validate()) return;

    setSaving(true);
    setMessage("");
    setSuccessRecordId(null);
    setSavedFusion(null);

    try {
      // 1. Persist the soil record
      const record = await soilRecordsApi.create({
        sample_code: values.sample_code.trim(),
        farm_field: values.farm_field.trim() || null,
        nitrogen: Number(values.nitrogen),
        phosphorus: Number(values.phosphorus),
        potassium: Number(values.potassium),
        ph: Number(values.ph),
        organic_matter: Number(values.organic_matter),
        moisture: Number(values.moisture),
      });

      // 2. Upload image if attached
      if (file) {
        try {
          await soilImagesApi.upload(file, record.id, setProgress);
        } catch (imgErr) {
          setMessage(
            `Soil record saved successfully, but image upload encountered an issue: ${
              imgErr instanceof Error ? imgErr.message : "Upload error"
            }`,
          );
          setSuccessRecordId(record.id);
          setSaving(false);
          return;
        }
      }

      const full = await assessmentsApi.get(record.id).catch(() => null);
      setSavedFusion(full);
      setSuccessRecordId(record.id);
      setMessage(
        `Assessment for "${record.sample_code}" saved and analyzed successfully!`,
      );
      // Reset form
      setValues(initialValues);
      setFile(null);
      setPreview("");
      setProgress(0);
      setErrors({});
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Unable to complete soil assessment.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardLayout>
      {/* Page Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <Cpu size={12} /> {tx("AI Soil Health Assessment")}
          </span>
          <h2 className="mt-2 text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight">
            {tx("New Field Soil Diagnostic")}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {tx("Enter laboratory measurements or capture soil photography for real-time crop & fertilizer advisories.")}
          </p>
        </div>

        {/* Quick Scenario Presets */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">
            {tx("Presets:")}
          </span>
          {presets.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => applyPreset(p.values)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-800 transition-all"
              title={p.desc}
            >
              {tx(p.name)}
            </button>
          ))}
        </div>
      </div>

      {/* Success Notification Alert */}
      {successRecordId && (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={22} className="text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-bold text-emerald-950 text-base">{message}</p>
                <p className="mt-1 text-xs text-emerald-700">
                  Data points and computer-vision features are indexed in PostgreSQL. You can view its full crop diagnostic report or download the printable A4 PDF.
                </p>
                {(savedFusion?.ml_soil_fertility?.available || savedFusion?.cnn_soil_classification?.available) && (
                  <div className="mt-2.5 rounded-xl border border-indigo-200 bg-white/90 p-3 text-xs text-slate-800 space-y-1">
                    {savedFusion?.ml_soil_fertility?.available && (
                      <p className="font-bold text-emerald-800">
                        Soil Fertility ML ({savedFusion.ml_soil_fertility.algorithm}):{" "}
                        {savedFusion.ml_soil_fertility.prediction} (
                        {Math.round((savedFusion.ml_soil_fertility.confidence || 0) * 100)}%)
                      </p>
                    )}
                    {savedFusion?.cnn_soil_classification?.available && (
                      <p className="font-bold text-indigo-800">
                        CNN Physical Soil Grading ({savedFusion.cnn_soil_classification.backbone}):{" "}
                        {savedFusion.cnn_soil_classification.prediction} (
                        {Math.round((savedFusion.cnn_soil_classification.confidence || 0) * 100)}%)
                      </p>
                    )}
                    {savedFusion.cross_modal_notes && savedFusion.cross_modal_notes.length > 0 && (
                      <p className="mt-1 text-[11px] text-slate-600">
                        {savedFusion.cross_modal_notes[0]}
                      </p>
                    )}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-3">
                  <Link
                    href={`/records?view=${successRecordId}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 shadow-sm"
                  >
                    <span>View Record Report</span>
                    <ArrowRight size={13} />
                  </Link>
                  <a
                    href={soilRecordsApi.reportPdfUrl(successRecordId)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Download size={13} />
                    <span>Download PDF Report</span>
                  </a>
                  {savedFusion && savedFusion.images.length > 0 && (
                    <Link
                      href="/images"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-50"
                    >
                      <span>Inspect Grad-CAM</span>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSuccessRecordId(null);
                      setSavedFusion(null);
                    }}
                    className="rounded-xl border border-emerald-300 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSuccessRecordId(null)}
              className="text-emerald-500 hover:text-emerald-700"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      {/* Error Notification Alert */}
      {message && !successRecordId && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-sm text-rose-800">
          <AlertCircle size={20} className="text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-bold">Assessment Verification Issue</p>
            <p className="mt-0.5 text-xs text-rose-700">{message}</p>
          </div>
          <button
            type="button"
            onClick={() => setMessage("")}
            className="text-rose-500 hover:text-rose-700"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Mode Selector: Full Lab + Photo vs Photo-Only CNN Screening */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setDiagnosticMode("full")}
            className={`rounded-lg px-3.5 py-2 transition-all ${
              diagnosticMode === "full"
                ? "bg-[#174b35] text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tx("Full Lab + Photo Assessment")}
          </button>
          <button
            type="button"
            onClick={() => setDiagnosticMode("photo_only")}
            className={`rounded-lg px-3.5 py-2 transition-all ${
              diagnosticMode === "photo_only"
                ? "bg-[#174b35] text-white shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tx("Photo-Only Physical Screening (No Lab Numbers)")}
          </button>
        </div>
        {diagnosticMode === "full" && (
          <button
            type="button"
            onClick={() => setShcOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
          >
            <FileText size={14} />
            <span>{shcOpen ? tx("Close") : tx("Auto-Fill from Soil Health Card Text")}</span>
          </button>
        )}
      </div>

      {diagnosticMode === "full" && shcNotice && (
        <div className="mb-6 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-900">
          <span className="font-medium">{shcNotice}</span>
          <button
            type="button"
            onClick={() => setShcNotice("")}
            className="text-emerald-600 hover:text-emerald-900"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {diagnosticMode === "full" && shcOpen && (
        <div className="mb-6 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {tx("Paste Soil Health Card / Lab Report Text")}
              </h3>
              <p className="text-xs text-slate-500">
                {tx("Paste any Government Soil Health Card (SHC) SMS, PDF text, or private soil lab report below. The system automatically extracts N, P, K (converting kg/ha to mg/kg if detected), pH, Organic Matter/Carbon, and Moisture.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setShcText("Sample: SHC-KVK-2026 | N: 138 mg/kg | P: 42 mg/kg | K: 108 mg/kg | pH: 6.5 | OC: 0.85% | Moisture: 23%")
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              {tx("Sample Text")}
            </button>
          </div>
          <textarea
            rows={3}
            value={shcText}
            onChange={(e) => setShcText(e.target.value)}
            placeholder="e.g. N: 140, P: 45, K: 110, pH: 6.8, OC: 1.1%, Moisture: 24%"
            className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-xs font-mono text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShcOpen(false)}
              className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              {tx("Close")}
            </button>
            <button
              type="button"
              onClick={() => applySoilCardText(shcText)}
              disabled={!shcText.trim()}
              className="rounded-xl bg-[#174b35] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#103c2a] disabled:opacity-50"
            >
              {tx("Extract & Auto-Fill Form")}
            </button>
          </div>
        </div>
      )}

      {diagnosticMode === "photo_only" ? (
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <Camera size={16} className="text-emerald-600" />
                {photoScreenTarget === "foliar" ? "Crop Leaf / Foliar Photo Input" : "Soil Camera / Photo Input"}
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setPhotoScreenTarget("soil");
                    setPhotoScreenResult(null);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 transition-all ${
                    photoScreenTarget === "soil"
                      ? "bg-white text-[#174b35] shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tx("Soil Texture (PSD CNN)")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoScreenTarget("foliar");
                    setPhotoScreenResult(null);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 transition-all ${
                    photoScreenTarget === "foliar"
                      ? "bg-white text-[#174b35] shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tx("Leaf NPK Deficiency CNN")}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {tx("Upload or snap a soil or plant leaf photo for real-time PyTorch CNN screening — no manual N, P, K numbers required.")}
              </p>

              {cameraOpen ? (
                <div className="mt-4">
                  <CameraCapture
                    onCapture={handleFileSelection}
                    onClose={() => setCameraOpen(false)}
                  />
                </div>
              ) : file && preview ? (
                <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview}
                    alt="Selected soil photo"
                    className="aspect-[4/3] w-full rounded-xl object-cover border border-emerald-200"
                  />
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-800">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFile(null);
                        setPreview("");
                        setPhotoScreenResult(null);
                      }}
                      className="text-xs font-bold text-rose-600 hover:underline"
                    >
                      Change Photo
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center hover:border-emerald-500 hover:bg-emerald-50/30 transition-all"
                  >
                    <UploadCloud size={24} className="text-emerald-600" />
                    <span className="mt-2 text-xs font-bold text-slate-700">{tx("Upload Photo")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center hover:border-emerald-500 hover:bg-emerald-50/30 transition-all"
                  >
                    <Camera size={24} className="text-teal-600" />
                    <span className="mt-2 text-xs font-bold text-slate-700">{tx("Use Live Camera")}</span>
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png"
                className="hidden"
                onChange={(e) => handleFileSelection(e.target.files?.[0])}
              />
              <input
                ref={mobileCameraInputRef}
                type="file"
                accept="image/jpeg,image/png"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFileSelection(e.target.files?.[0])}
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => mobileCameraInputRef.current?.click()}
                  className="text-[11px] font-semibold text-teal-700 hover:underline"
                >
                  Open native Android rear camera (capture=environment)
                </button>
              </div>

              <button
                type="button"
                disabled={!file || screeningPhoto}
                onClick={() => void runPhotoOnlyScreening()}
                className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl bg-[#174b35] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#103c2a] disabled:opacity-50"
              >
                <Sparkles size={16} />
                <span>
                  {screeningPhoto
                    ? tx("Screening Photo...")
                    : tx("Run AI Screening")}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
              {photoScreenResult ? (
                <div className="space-y-5">
                  {(() => {
                    const activePrediction =
                      photoScreenResult.target === "foliar"
                        ? photoScreenResult.foliar_npk_classification
                        : photoScreenResult.cnn_soil_classification;
                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div>
                            <h3 className="text-base font-extrabold text-slate-900">
                              {photoScreenResult.target === "foliar"
                                ? "Foliar NPK Nutrient Deficiency Screening"
                                : "Visual Physical Soil Screening Result"}
                            </h3>
                            <p className="text-xs text-slate-500">
                              {photoScreenResult.original_filename} · {photoScreenResult.width}×{photoScreenResult.height}
                            </p>
                          </div>
                          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800">
                            {activePrediction?.available
                              ? `${activePrediction.prediction} (${Math.round((activePrediction.confidence || 0) * 100)}%)`
                              : activePrediction?.status || "Unavailable"}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          {photoScreenResult.previews.corrected_data_url && (
                            <div>
                              <span className="text-[11px] font-bold text-slate-600 block mb-1">224×224 Color Corrected</span>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={photoScreenResult.previews.corrected_data_url} alt="Corrected soil" className="w-full aspect-square rounded-xl border border-slate-200 object-cover" />
                            </div>
                          )}
                          {photoScreenResult.previews.segmented_data_url && (
                            <div>
                              <span className="text-[11px] font-bold text-slate-600 block mb-1">GrabCut Foreground</span>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={photoScreenResult.previews.segmented_data_url} alt="Segmented soil" className="w-full aspect-square rounded-xl border border-slate-200 object-cover bg-slate-50" />
                            </div>
                          )}
                          {photoScreenResult.previews.gradcam_data_url && (
                            <div>
                              <span className="text-[11px] font-bold text-indigo-700 block mb-1">PyTorch CNN Grad-CAM</span>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={photoScreenResult.previews.gradcam_data_url} alt="Grad-CAM overlay" className="w-full aspect-square rounded-xl border border-indigo-200 object-cover" />
                            </div>
                          )}
                        </div>

                        {activePrediction?.probabilities && (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {Object.entries(activePrediction.probabilities).map(([cls, prob]) => (
                              <div key={cls} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                                <div className="flex justify-between font-bold text-slate-800">
                                  <span className="truncate">{cls}</span>
                                  <span>{Math.round(prob * 100)}%</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {photoScreenResult.foliar_npk_classification?.agronomic_guidance && (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs space-y-1.5">
                            <p className="font-bold text-emerald-950">Agronomic Nutrient Diagnosis &amp; Action</p>
                            <p className="text-emerald-900">
                              <span className="font-semibold">Symptoms:</span>{" "}
                              {photoScreenResult.foliar_npk_classification.agronomic_guidance.visual_symptoms}
                            </p>
                            <p className="text-emerald-900">
                              <span className="font-semibold">Likely Status:</span>{" "}
                              {photoScreenResult.foliar_npk_classification.agronomic_guidance.likely_nutrient_state}
                            </p>
                            <p className="text-emerald-950 font-medium">
                              <span className="font-semibold">Recommended Action:</span>{" "}
                              {photoScreenResult.foliar_npk_classification.agronomic_guidance.recommended_action}
                            </p>
                          </div>
                        )}
                      </>
                    );
                  })()}

                  <div className="grid gap-3 sm:grid-cols-3 text-xs">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <span className="text-[10px] font-bold uppercase text-slate-400">OpenCV Tone</span>
                      <p className="mt-1 font-bold text-slate-900">
                        {photoScreenResult.visual_analysis.dominant_color_hex.toUpperCase()} · Darkness {photoScreenResult.visual_analysis.soil_tone.darkness_index}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Surface Roughness</span>
                      <p className="mt-1 font-bold text-slate-900">
                        Edge {photoScreenResult.visual_analysis.texture.edge_density_pct}% · {photoScreenResult.visual_analysis.texture.estimated_class}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Sharpness / Light</span>
                      <p className="mt-1 font-bold text-slate-900">
                        {photoScreenResult.visual_analysis.texture.sharpness_score}/100 · {photoScreenResult.visual_analysis.texture.illumination}
                      </p>
                    </div>
                  </div>

                  <p className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900 leading-relaxed">
                    {photoScreenResult.scientific_note}
                  </p>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setDiagnosticMode("full")}
                      className="rounded-xl bg-[#174b35] px-4 py-2 text-xs font-bold text-white hover:bg-[#103c2a]"
                    >
                      Add Lab NPK Numbers &amp; Save Full Record &rarr;
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center">
                  <Camera size={28} className="mx-auto text-slate-300 mb-3" />
                  <h4 className="font-bold text-slate-800 text-sm">
                    {photoScreenTarget === "foliar"
                      ? "Ready for Crop Leaf NPK Deficiency Screening"
                      : "Ready for Camera-Only Physical Soil Screening"}
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                    {photoScreenTarget === "foliar"
                      ? "Upload or snap a crop leaf photograph on the left to classify Healthy vs Nitrogen (N), Phosphorus (P), or Potassium (K) deficiency with PyTorch Grad-CAM."
                      : "Upload or snap a close-range soil photo on the left to inspect ResNet-18 PSD particle-size grading, GrabCut isolation, OpenCV surface cues, and Grad-CAM heatmaps."}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
      /* Main Dual-Column Workspace */
      <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Left Column: Form Inputs (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Section 1: Identification */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <FileText size={16} className="text-emerald-600" />
              {tx("1. Sample Identification")}
            </h3>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                  {tx("Sample ID")} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={values.sample_code}
                  onChange={(e) =>
                    setValues({ ...values, sample_code: e.target.value })
                  }
                  placeholder="e.g. FIELD-A2-2026"
                  className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm font-medium outline-none transition-all ${
                    errors.sample_code
                      ? "border-rose-400 bg-rose-50/30 text-rose-900 focus:ring-2 focus:ring-rose-200"
                      : "border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  }`}
                />
                {errors.sample_code && (
                  <p className="mt-1 text-xs text-rose-600">{errors.sample_code}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                  {tx("Farm / Field Name")}
                </label>
                <input
                  type="text"
                  value={values.farm_field}
                  onChange={(e) =>
                    setValues({ ...values, farm_field: e.target.value })
                  }
                  placeholder="e.g. Green Acres - Parcel #7"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Macronutrients (N, P, K) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Leaf size={16} className="text-emerald-600" />
                {tx("2. Primary Macronutrients (NPK)")}
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                {tx("Unit: mg/kg (ppm)")}
              </span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {/* Nitrogen */}
              <div>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <span>{tx("Nitrogen (N)")} *</span>
                  <span title="Available nitrogen (mg/kg). Drives vegetative leaf growth; optimal 100-160 mg/kg." className="text-slate-400 cursor-help">
                    <HelpCircle size={13} />
                  </span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="2000"
                    value={values.nitrogen}
                    onChange={(e) =>
                      setValues({ ...values, nitrogen: e.target.value })
                    }
                    placeholder="e.g. 140"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">
                    mg/kg
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{tx("Target:")} 100–160</p>
                {errors.nitrogen && (
                  <p className="mt-0.5 text-xs text-rose-600">{errors.nitrogen}</p>
                )}
              </div>

              {/* Phosphorus */}
              <div>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <span>{tx("Phosphorus (P)")} *</span>
                  <span title="Available phosphorus (mg/kg). Essential for root development and flowering; optimal 30-60 mg/kg." className="text-slate-400 cursor-help">
                    <HelpCircle size={13} />
                  </span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="2000"
                    value={values.phosphorus}
                    onChange={(e) =>
                      setValues({ ...values, phosphorus: e.target.value })
                    }
                    placeholder="e.g. 45"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">
                    mg/kg
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{tx("Target:")} 30–60</p>
                {errors.phosphorus && (
                  <p className="mt-0.5 text-xs text-rose-600">{errors.phosphorus}</p>
                )}
              </div>

              {/* Potassium */}
              <div>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <span>{tx("Potassium (K)")} *</span>
                  <span title="Exchangeable potassium (mg/kg). Regulates water uptake and drought resilience; optimal 80-140 mg/kg." className="text-slate-400 cursor-help">
                    <HelpCircle size={13} />
                  </span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max="2000"
                    value={values.potassium}
                    onChange={(e) =>
                      setValues({ ...values, potassium: e.target.value })
                    }
                    placeholder="e.g. 110"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">
                    mg/kg
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{tx("Target:")} 80–140</p>
                {errors.potassium && (
                  <p className="mt-0.5 text-xs text-rose-600">{errors.potassium}</p>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Chemical & Physical (pH, OM, Moisture) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Scale size={16} className="text-teal-600" />
              {tx("3. Soil Chemical Balance & Moisture")}
            </h3>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {/* Soil pH */}
              <div>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <span>{tx("Soil pH (0 - 14)")} *</span>
                  <span title="Soil acidity/alkalinity on 0-14 scale. Optimal 6.0-7.5 maximizes N, P, K, and micronutrient availability." className="text-slate-400 cursor-help">
                    <HelpCircle size={13} />
                  </span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="14"
                    value={values.ph}
                    onChange={(e) => setValues({ ...values, ph: e.target.value })}
                    placeholder="e.g. 6.8"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">
                    pH
                  </span>
                </div>
                {/* pH Scale Gradient bar */}
                <div className="mt-2 h-1.5 w-full rounded-full bg-gradient-to-r from-red-500 via-emerald-500 to-blue-600 opacity-80" />
                <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
                  <span>{tx("Acidic (<6)")}</span>
                  <span className="text-emerald-600 font-semibold">6.0–7.5</span>
                  <span>{tx("Alkaline (>7.5)")}</span>
                </div>
                {errors.ph && (
                  <p className="mt-0.5 text-xs text-rose-600">{errors.ph}</p>
                )}
              </div>

              {/* Organic Matter */}
              <div>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <span>{tx("Organic Matter (%)")} *</span>
                  <span title="Humus & Soil Organic Matter % (or Organic Carbon % x 1.724). Drives microbial activity, water retention, and CEC; ideal > 2.5%." className="text-slate-400 cursor-help">
                    <HelpCircle size={13} />
                  </span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={values.organic_matter}
                    onChange={(e) =>
                      setValues({ ...values, organic_matter: e.target.value })
                    }
                    placeholder="e.g. 3.5"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">
                    %
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{tx("Ideal: > 2.5%")}</p>
                {errors.organic_matter && (
                  <p className="mt-0.5 text-xs text-rose-600">
                    {errors.organic_matter}
                  </p>
                )}
              </div>

              {/* Moisture Content */}
              <div>
                <label className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase tracking-wide">
                  <span>{tx("Moisture Content (%)")} *</span>
                  <span title="Volumetric/gravimetric soil water percentage. Controls root nutrient diffusion; optimal 18%-32% for most upland crops." className="text-slate-400 cursor-help">
                    <HelpCircle size={13} />
                  </span>
                </label>
                <div className="relative mt-1.5">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={values.moisture}
                    onChange={(e) =>
                      setValues({ ...values, moisture: e.target.value })
                    }
                    placeholder="e.g. 24"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">
                    %
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{tx("Ideal: 18% - 32%")}</p>
                {errors.moisture && (
                  <p className="mt-0.5 text-xs text-rose-600">{errors.moisture}</p>
                )}
              </div>
            </div>
          </div>

          {/* Section 4: Soil Visual Imagery & Camera Capture */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Camera size={16} className="text-emerald-600" />
                {tx("4. Soil Visual Evidence (Optional)")}
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                {tx("JPEG / PNG up to 10MB")}
              </span>
            </div>

            {/* If camera is open */}
            {cameraOpen ? (
              <div className="mt-4">
                <CameraCapture
                  onCapture={handleFileSelection}
                  onClose={() => setCameraOpen(false)}
                />
              </div>
            ) : file && preview ? (
              /* Attached Image Preview */
              <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview}
                    alt="Attached soil preview"
                    className="h-20 w-20 rounded-xl object-cover border border-emerald-200 shadow-xs"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {file.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {(file.size / (1024 * 1024)).toFixed(2)} MB · {file.type}
                    </p>
                    <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-bold text-emerald-700">
                      <Check size={12} /> {tx("Ready for 224x224 CNN preprocessing")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFile(null);
                      setPreview("");
                    }}
                    className="rounded-xl border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                    title={tx("Remove attached image")}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            ) : (
              /* Drag & Drop or Camera Choice */
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center hover:border-emerald-500 hover:bg-emerald-50/30 transition-all group"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 group-hover:scale-105 transition-transform">
                    <UploadCloud size={24} />
                  </div>
                  <p className="mt-2 text-xs font-bold text-slate-700">
                    {tx("Upload Soil Photograph")}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {tx("Click to browse files")}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center hover:border-emerald-500 hover:bg-emerald-50/30 transition-all group"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 group-hover:scale-105 transition-transform">
                    <Camera size={24} />
                  </div>
                  <p className="mt-2 text-xs font-bold text-slate-700">
                    {tx("Use Live Camera")}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {tx("Environment camera lens")}
                  </p>
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              className="hidden"
              onChange={(e) => handleFileSelection(e.target.files?.[0])}
            />
            <input
              ref={mobileCameraInputRef}
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileSelection(e.target.files?.[0])}
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => mobileCameraInputRef.current?.click()}
                className="text-[11px] font-semibold text-teal-700 hover:underline"
              >
                {tx("Or open native Android rear camera (capture=environment)")}
              </button>
            </div>
          </div>

          {/* Submission Bar */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 hover:from-emerald-700 hover:to-teal-700 transition-all disabled:opacity-50"
            >
              <Save size={18} />
              <span>
                {saving
                  ? progress > 0
                    ? `${tx("Uploading Image")} (${progress}%)...`
                    : tx("Saving Assessment...")
                  : tx("Save Soil Assessment & Generate Advisory")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setValues(initialValues);
                setFile(null);
                setPreview("");
                setErrors({});
                setMessage("");
                setSuccessRecordId(null);
              }}
              className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-all"
            >
              {tx("Reset")}
            </button>
          </div>
        </div>

        {/* Right Column: Real-Time AI Diagnostic & Crop Advisory (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sticky top-28">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Sparkles size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">
                    {tx("Rule-Based Agronomic Advisory")}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {tx("Threshold heuristics & crop suitability (not ML probabilities)")}
                  </p>
                </div>
              </div>
              {evaluating && (
                <span className="text-[10px] font-bold text-emerald-600 animate-pulse">
                  {tx("Evaluating...")}
                </span>
              )}
            </div>

            {liveAdvisory && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/50 px-3 py-2">
                <button
                  type="button"
                  onClick={() => void speakAdvisory()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#174b35] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#103c2a]"
                >
                  {speaking ? <Square size={12} /> : <Volume2 size={14} />}
                  <span>{speaking ? t("stop_audio") : t("listen_advisory")}</span>
                </button>
                <span className="text-[11px] font-medium text-emerald-800 truncate">
                  {voiceNote || LANGUAGE_NAMES[lang]}
                </span>
              </div>
            )}

            {liveAdvisory ? (
              <div className="mt-5 space-y-5">
                {/* Composite Health Score Badge */}
                <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 p-5 text-white shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      {tx("Soil Health Index (SHI)")}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                        liveAdvisory.rating_color === "emerald"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : liveAdvisory.rating_color === "teal"
                          ? "bg-teal-500/20 text-teal-300 border border-teal-500/30"
                          : liveAdvisory.rating_color === "amber"
                          ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                          : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      {translateTerm(liveAdvisory.rating)}
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold tracking-tight text-white">
                      {liveAdvisory.overall_shi}
                    </span>
                    <span className="text-slate-400 text-sm font-semibold">/ 100</span>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-3 h-2 w-full rounded-full bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        liveAdvisory.rating_color === "emerald"
                          ? "bg-emerald-500"
                          : liveAdvisory.rating_color === "teal"
                          ? "bg-teal-400"
                          : liveAdvisory.rating_color === "amber"
                          ? "bg-amber-400"
                          : "bg-rose-500"
                      }`}
                      style={{ width: `${liveAdvisory.overall_shi}%` }}
                    />
                  </div>
                </div>

                {/* Specific Diagnostic Highlights */}
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    {tx("Chemical Status Analysis")}
                  </p>
                  <div className="grid gap-2">
                    {/* pH */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs">
                      <div className="flex justify-between font-bold text-slate-800">
                        <span>{tx("Soil Reaction")} (pH {liveAdvisory.parameters.ph.value})</span>
                        <span
                          className={`font-semibold ${
                            liveAdvisory.parameters.ph.level === "optimal"
                              ? "text-emerald-700"
                              : liveAdvisory.parameters.ph.level === "warning"
                              ? "text-amber-700"
                              : "text-rose-700"
                          }`}
                        >
                          {translateTerm(liveAdvisory.parameters.ph.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600 leading-relaxed text-[11px]">
                        {liveAdvisory.parameters.ph.advice}
                      </p>
                    </div>

                    {/* Nitrogen */}
                    <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs">
                      <div className="flex justify-between font-bold text-slate-800">
                        <span>{tx("Nitrogen (N)")} ({liveAdvisory.parameters.nitrogen.value} mg/kg)</span>
                        <span
                          className={`font-semibold ${
                            liveAdvisory.parameters.nitrogen.level === "optimal"
                              ? "text-emerald-700"
                              : "text-rose-700"
                          }`}
                        >
                          {translateTerm(liveAdvisory.parameters.nitrogen.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600 leading-relaxed text-[11px]">
                        {liveAdvisory.parameters.nitrogen.advice}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Recommended Crops Ranking */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {tx("Target Crop Suitability")}
                    </p>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-[10px] font-bold">
                      {(["all", "kharif", "rabi", "year-round"] as const).map((season) => (
                        <button
                          key={season}
                          type="button"
                          onClick={() => setCropSeasonFilter(season)}
                          className={`rounded-md px-2 py-0.5 capitalize transition-colors ${
                            cropSeasonFilter === season
                              ? "bg-white text-emerald-800 shadow-2xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {season === "all" ? tx("All") : season === "kharif" ? tx("Kharif") : season === "rabi" ? tx("Rabi") : tx("Year-Round")}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {liveAdvisory.crops
                      .filter(
                        (crop) =>
                          cropSeasonFilter === "all" ||
                          crop.season.toLowerCase().includes(cropSeasonFilter),
                      )
                      .slice(0, 3)
                      .map((crop) => (
                      <div
                        key={crop.id}
                        className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs hover:border-emerald-300 transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-bold text-slate-900 text-sm">
                              {translateTerm(crop.name)}
                            </span>
                            <span className="text-[11px] text-slate-400 ml-2">
                              {translateTerm(crop.season)}
                            </span>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                              crop.suitability_score >= 80
                                ? "bg-emerald-100 text-emerald-800"
                                : crop.suitability_score >= 60
                                ? "bg-teal-100 text-teal-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {crop.suitability_score}% {tx("Match")}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 leading-normal">
                          {crop.match_explanation || crop.description}
                        </p>
                        <div className="mt-2 rounded-lg bg-emerald-50/60 p-2 text-[11px] text-emerald-900 font-medium border border-emerald-100">
                          <span className="font-bold text-emerald-950">{tx("Nutrient Plan")}: </span>
                          {crop.fertilizer_plan}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Fertilizer Amendment Recommendation */}
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    {tx("Calculated Fertilizer Application")} (kg/ha)
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-white p-2 border border-slate-200/80">
                      <span className="text-[10px] text-slate-400 block font-semibold">
                        Urea (46% N)
                      </span>
                      <span className="font-extrabold text-slate-900 text-sm">
                        {liveAdvisory.fertilizer_recommendations.recommended_urea_kg_ha}
                      </span>
                      <span className="text-[10px] text-slate-400 block">kg/ha</span>
                    </div>

                    <div className="rounded-lg bg-white p-2 border border-slate-200/80">
                      <span className="text-[10px] text-slate-400 block font-semibold">
                        DAP (46% P)
                      </span>
                      <span className="font-extrabold text-slate-900 text-sm">
                        {liveAdvisory.fertilizer_recommendations.recommended_dap_kg_ha}
                      </span>
                      <span className="text-[10px] text-slate-400 block">kg/ha</span>
                    </div>

                    <div className="rounded-lg bg-white p-2 border border-slate-200/80">
                      <span className="text-[10px] text-slate-400 block font-semibold">
                        MOP (60% K)
                      </span>
                      <span className="font-extrabold text-slate-900 text-sm">
                        {liveAdvisory.fertilizer_recommendations.recommended_mop_kg_ha}
                      </span>
                      <span className="text-[10px] text-slate-400 block">kg/ha</span>
                    </div>
                  </div>
                  {liveAdvisory.fertilizer_recommendations.application_schedule &&
                    liveAdvisory.fertilizer_recommendations.application_schedule.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-2.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          {tx("Split Application Schedule")}
                        </p>
                        {liveAdvisory.fertilizer_recommendations.application_schedule.map((st) => (
                          <div
                            key={st.stage}
                            className="rounded-lg bg-white px-2.5 py-1.5 border border-slate-200/70 text-[11px]"
                          >
                            <div className="flex justify-between font-bold text-slate-800">
                              <span>{st.stage}</span>
                              <span className="text-emerald-700">
                                U {st.urea_kg_ha} · D {st.dap_kg_ha} · M {st.mop_kg_ha}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500 mt-0.5">{st.timing}</p>
                          </div>
                        ))}
                      </div>
                    )}
                </div>
              </div>
            ) : (
              <div className="py-16 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mx-auto mb-3">
                  <FlaskConical size={26} />
                </div>
                <h4 className="font-bold text-slate-800 text-sm">
                  {tx("Awaiting Soil Data Input")}
                </h4>
                <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                  {tx("Enter macronutrients, pH, and organic matter or choose a preset to trigger rule-based evaluation and ML classification.")}
                </p>
              </div>
            )}

            {/* Trained ML Soil Fertility Classifier + SHAP TreeExplainer */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu size={16} className="text-emerald-700" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {tx("ML Soil Fertility Grade")} (HistGradientBoosting + SHAP)
                  </h4>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    (mlPrediction?.soil_fertility_prediction?.available ?? mlStatus?.soil_fertility_classifier?.available)
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {(mlPrediction?.soil_fertility_prediction?.available ?? mlStatus?.soil_fertility_classifier?.available)
                    ? `v${mlPrediction?.soil_fertility_prediction?.model_version || mlStatus?.soil_fertility_classifier?.model_version || "1.0.0"}`
                    : tx("Not Trained")}
                </span>
              </div>

              {mlPrediction?.soil_fertility_prediction?.available && mlPrediction.soil_fertility_prediction.prediction ? (
                <div className="mt-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 text-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800">
                      {tx("ML Soil Fertility Grade")}:{" "}
                      <span className="text-emerald-800">{translateTerm(mlPrediction.soil_fertility_prediction.prediction)}</span>
                    </span>
                    <span className="font-bold text-emerald-700">
                      {Math.round((mlPrediction.soil_fertility_prediction.confidence || 0) * 100)}%
                    </span>
                  </div>

                  {mlPrediction.soil_fertility_prediction.probabilities && (
                    <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                      {Object.entries(mlPrediction.soil_fertility_prediction.probabilities).map(([cls, prob]) => (
                        <div key={cls} className="rounded-lg bg-white/80 px-2 py-1 border border-emerald-100 text-center">
                          <span className="block truncate font-semibold text-slate-600">{translateTerm(cls)}</span>
                          <span className="font-bold text-slate-900">{Math.round(prob * 100)}%</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {mlExplanation?.available && mlExplanation.soil_fertility_explanation && (
                    <div className="pt-2 border-t border-emerald-100 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        {tx("TreeSHAP Feature Attributions")} (shap v{mlExplanation.shap_version || "0.54"})
                      </p>
                      {mlExplanation.soil_fertility_explanation.top_drivers.map((drv) => {
                        const pct = Math.min(
                          100,
                          Math.round((mlExplanation.soil_fertility_explanation?.normalized_importance[drv.feature] || 0) * 100),
                        );
                        const positive = drv.shap_value >= 0;
                        return (
                          <div key={drv.feature} className="space-y-0.5 text-[11px]">
                            <div className="flex justify-between font-medium">
                              <span className="capitalize text-slate-700">{drv.feature.replace("_", " ")}</span>
                              <span className={positive ? "font-bold text-emerald-700" : "font-bold text-rose-600"}>
                                {positive ? "+" : ""}
                                {drv.shap_value.toFixed(3)} log-odds ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-white overflow-hidden border border-slate-100">
                              <div
                                className={`h-full rounded-full ${positive ? "bg-emerald-500" : "bg-rose-400"}`}
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-[11px] text-slate-500">
                  Enter soil N, P, K, pH, and Organic Matter values to compute ML Soil Fertility &amp; SHAP attributions.
                </p>
              )}
            </div>

            {/* Strictly Separate ML Gradient-Boosted NPK Classification Panel */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu size={16} className="text-indigo-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {tx("ML NPK Classifier (GradientBoosting)")}
                  </h4>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    (mlPrediction?.available ?? mlStatus?.available)
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {(mlPrediction?.available ?? mlStatus?.available)
                    ? `v${mlPrediction?.model_version || mlStatus?.model_version || "1.0.0"}`
                    : tx("Not Trained")}
                </span>
              </div>

              {mlPrediction?.available && mlPrediction.predictions ? (
                <div className="mt-3 space-y-2">
                  {(
                    [
                      ["Nitrogen", mlPrediction.predictions.nitrogen_status],
                      ["Phosphorus", mlPrediction.predictions.phosphorus_status],
                      ["Potassium", mlPrediction.predictions.potassium_status],
                    ] as const
                  ).map(([label, pred]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/40 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-slate-800">{label}</span>
                      <div className="text-right">
                        <span className="font-bold text-indigo-800">
                          {pred.classification}
                        </span>
                        {pred.probabilities && (
                          <span className="ml-2 text-[10px] text-slate-500">
                            (
                            {Math.round(
                              (pred.probabilities[pred.classification] ?? 0) * 100,
                            )}
                            % conf.)
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 space-y-2.5 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 text-[11px] text-amber-900">
                  <div>
                    <p className="font-bold">
                      {mlPrediction?.status ||
                        mlStatus?.status ||
                        "NOT_TRAINED: INSUFFICIENT_VALIDATED_LABELS"}
                    </p>
                    <p className="mt-1 text-amber-800 leading-relaxed">
                      {mlPrediction?.message ||
                        mlStatus?.reason ||
                        "No trained direct classifier is available; see validated concentration regression & rule-based outputs."}
                    </p>
                  </div>

                  {mlPrediction?.npk_regression?.available && mlPrediction.npk_regression.nutrients && (
                    <div className="rounded-lg border border-indigo-200 bg-white p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-800">
                          {tx("Path B/C: ML Regression + Agronomic Thresholds")}
                        </span>
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold text-indigo-800">
                          v{mlPrediction.npk_regression.model_version || "1.0.0"}
                        </span>
                      </div>

                      {mlPrediction.npk_regression.ood_detected &&
                        mlPrediction.npk_regression.ood_warnings &&
                        mlPrediction.npk_regression.ood_warnings.length > 0 && (
                          <div className="rounded border border-amber-300 bg-amber-50 p-2 text-[10px] text-amber-900">
                            <p className="font-bold">Out-of-Distribution / Uncertainty Notice</p>
                            <p className="mt-0.5">{mlPrediction.npk_regression.ood_warnings[0]}</p>
                          </div>
                        )}

                      <div className="space-y-1.5">
                        {(["nitrogen", "phosphorus", "potassium"] as const).map((nutrient) => {
                          const item = mlPrediction.npk_regression?.nutrients?.[nutrient];
                          if (!item) return null;
                          const st = item.threshold_interpretation?.status;
                          const badgeCls =
                            st === "Deficient"
                              ? "bg-rose-100 text-rose-800"
                              : st === "Excessive"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-800";
                          return (
                            <div
                              key={nutrient}
                              className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 text-[10px] space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold capitalize text-slate-900">
                                  {translateTerm(nutrient === "nitrogen" ? "Nitrogen (N)" : nutrient === "phosphorus" ? "Phosphorus (P)" : "Potassium (K)")}
                                </span>
                                {item.available && st ? (
                                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}>
                                    {translateTerm(st)}
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                    Withheld (Low R²)
                                  </span>
                                )}
                              </div>
                              {item.available ? (
                                <>
                                  <div className="flex items-center justify-between text-slate-700">
                                    <span className="font-semibold">
                                      Est. {item.predicted_concentration} {item.unit}
                                    </span>
                                    {item.prediction_interval_80pct && (
                                      <span className="text-slate-500">
                                        80% PI: {item.prediction_interval_80pct.lower}–{item.prediction_interval_80pct.upper} {item.unit}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-slate-500 leading-snug">{item.lab_method}</p>
                                  {item.limitations && item.limitations[0] && (
                                    <p className="text-[9px] text-slate-400 leading-snug">{item.limitations[0]}</p>
                                  )}
                                </>
                              ) : (
                                <p className="text-slate-500 leading-snug">{item.reason}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {mlPrediction?.rule_based_fallback && (
                    <div className="rounded-lg border border-amber-200 bg-white/80 p-2.5 space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">
                        {tx("Rule-Based NPK Fallback (Not ML)")} — {mlPrediction.rule_based_fallback.unit}
                      </p>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        {(
                          [
                            ["N", mlPrediction.rule_based_fallback.assessments.nitrogen_status],
                            ["P", mlPrediction.rule_based_fallback.assessments.phosphorus_status],
                            ["K", mlPrediction.rule_based_fallback.assessments.potassium_status],
                          ] as const
                        ).map(([sym, item]) => (
                          <div key={sym} className="rounded bg-amber-50 px-1.5 py-1 border border-amber-100">
                            <span className="block text-[10px] font-bold text-slate-600">{sym}</span>
                            <span className="block font-bold text-amber-900">
                              {translateTerm(item.classification)}
                            </span>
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
      </form>
      )}
    </DashboardLayout>
  );
}
