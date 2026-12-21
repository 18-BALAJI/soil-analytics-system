"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  FlaskConical,
  Info,
  Leaf,
  Microscope,
  RotateCcw,
  Sparkles,
  Sprout,
  Sun,
} from "lucide-react";
import CameraPanel from "../components/CameraPanel";
import DashboardLayout from "../components/DashboardLayout";
import ErrorState from "../components/ErrorState";
import ImageViewer, { ImageStageItem } from "../components/ImageViewer";
import LoadingSkeleton from "../components/LoadingSkeleton";
import PageHeader from "../components/PageHeader";
import SoilReportView from "../components/SoilReportView";
import StatusBadge from "../components/StatusBadge";
import StepProgress, { StepItem } from "../components/StepProgress";
import Toast, { ToastTone } from "../components/Toast";
import UploadPanel from "../components/UploadPanel";
import {
  FullAssessmentResult,
  ImageScreenResult,
  MlPredictionResponse,
  SoilAdvisory,
  SoilField,
  SoilRecord,
  assessmentsApi,
  fieldsApi,
  mlApi,
  soilImagesApi,
  soilRecordsApi,
} from "../lib/api";
import { useI18n } from "../lib/i18n";
import { parseSoilHealthCardText } from "../lib/shcParser";
import { playLocalizedAdvisory, stopLocalizedAdvisory } from "../lib/speech";

interface FormState {
  sample_code: string;
  farm_field: string;
  field_id: string;
  nitrogen: string;
  phosphorus: string;
  potassium: string;
  ph: string;
  organic_matter: string;
  moisture: string;
}

const INITIAL_FORM: FormState = {
  sample_code: "",
  farm_field: "",
  field_id: "",
  nitrogen: "",
  phosphorus: "",
  potassium: "",
  ph: "",
  organic_matter: "",
  moisture: "",
};

const QUICK_FILL_EXAMPLES = [
  {
    id: "loam",
    label: "Healthy Loam Sample",
    values: {
      nitrogen: "135",
      phosphorus: "48",
      potassium: "110",
      ph: "6.8",
      organic_matter: "3.4",
      moisture: "24",
    },
  },
  {
    id: "acidic",
    label: "Low-pH Acidic Plot",
    values: {
      nitrogen: "72",
      phosphorus: "22",
      potassium: "65",
      ph: "5.2",
      organic_matter: "1.9",
      moisture: "28",
    },
  },
  {
    id: "sandy",
    label: "Dry Sandy Field",
    values: {
      nitrogen: "58",
      phosphorus: "19",
      potassium: "48",
      ph: "7.6",
      organic_matter: "1.1",
      moisture: "12",
    },
  },
];

function AnalysisWorkspace() {
  const searchParams = useSearchParams();
  const { lang, tx, txf, translateTerm } = useI18n();

  const [mode, setMode] = useState<"lab" | "photo">(() =>
    searchParams.get("tab") === "photo" ? "photo" : "lab",
  );
  const [step, setStep] = useState<number>(0);

  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [fields, setFields] = useState<SoilField[]>([]);
  const [shcOpen, setShcOpen] = useState(false);
  const [shcText, setShcText] = useState("");
  const [shcSummary, setShcSummary] = useState<string | null>(null);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [savedRecord, setSavedRecord] = useState<SoilRecord | null>(null);
  const [advisory, setAdvisory] = useState<SoilAdvisory | null>(null);
  const [mlPrediction, setMlPrediction] = useState<MlPredictionResponse | null>(null);
  const [fullAssessment, setFullAssessment] = useState<FullAssessmentResult | null>(null);

  // Photo-only screening state
  const [screenTarget, setScreenTarget] = useState<"soil" | "foliar">("soil");
  const [screenFile, setScreenFile] = useState<File | null>(null);
  const [screenPreviewUrl, setScreenPreviewUrl] = useState<string | null>(null);
  const [screenCameraOpen, setScreenCameraOpen] = useState(false);
  const [screening, setScreening] = useState(false);
  const [screenResult, setScreenResult] = useState<ImageScreenResult | null>(null);

  // Voice synthesis state
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [spokenScript, setSpokenScript] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      stopLocalizedAdvisory(audioRef);
    };
  }, []);

  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);

  useEffect(() => {
    fieldsApi
      .list()
      .then((res) => setFields(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  useEffect(() => {
    return () => {
      if (screenPreviewUrl) URL.revokeObjectURL(screenPreviewUrl);
    };
  }, [screenPreviewUrl]);

  const generateSampleCode = () => {
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
      now.getDate(),
    ).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
    setForm((prev) => ({ ...prev, sample_code: `SMPL-${stamp}` }));
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setForm((prev) => {
        if (prev.sample_code) return prev;
        const now = new Date();
        const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(
          now.getDate(),
        ).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
        return { ...prev, sample_code: `SMPL-${stamp}` };
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const steps: StepItem[] = useMemo(
    () => [
      {
        id: "field",
        title: tx("Field Info", { hi: "खेत जानकारी", kn: "ಕ್ಷೇತ್ರ ಮಾಹಿತಿ", ta: "நில விவரம்" }),
        subtitle: tx("Sample & plot", { hi: "नमूना और खेत" }),
      },
      {
        id: "measurements",
        title: tx("Soil Values", { hi: "मिट्टी के मान", kn: "ಮಣ್ಣಿನ ಮೌಲ್ಯಗಳು", ta: "மண் அளவுகள்" }),
        subtitle: tx("Lab numbers", { hi: "लैब रिपोर्ट मान" }),
      },
      {
        id: "photo",
        title: tx("Soil Photo", { hi: "मिट्टी फ़ोटो", kn: "ಮಣ್ಣಿನ ಚಿತ್ರ", ta: "மண் படம்" }),
        subtitle: tx("Optional + review", { hi: "वैकल्पिक फ़ोटो" }),
      },
      {
        id: "results",
        title: tx("Your Plan", { hi: "आपकी योजना", kn: "ನಿಮ್ಮ ಯೋಜನೆ", ta: "உங்கள் திட்டம்" }),
        subtitle: tx("Actions & crops", { hi: "उर्वरक व फसलें" }),
      },
    ],
    [tx],
  );

  const handleParseShc = () => {
    if (!shcText.trim()) {
      setToast({
        message: tx("Paste text from a Soil Health Card first.", { hi: "पहले मृदा स्वास्थ्य कार्ड का टेक्स्ट पेस्ट करें।" }),
        tone: "info",
      });
      return;
    }
    const parsed = parseSoilHealthCardText(shcText);
    if (parsed.extractedFields.length === 0) {
      setToast({
        message: tx("Could not detect recognized Soil Health Card fields in that text.", {
          hi: "टेक्स्ट में मान्य मृदा कार्ड फ़ील्ड नहीं मिले।",
        }),
        tone: "error",
      });
      return;
    }
    setForm((prev) => ({
      ...prev,
      sample_code: parsed.sample_code || prev.sample_code,
      farm_field: parsed.farm_field || prev.farm_field,
      nitrogen: parsed.nitrogen ?? prev.nitrogen,
      phosphorus: parsed.phosphorus ?? prev.phosphorus,
      potassium: parsed.potassium ?? prev.potassium,
      ph: parsed.ph ?? prev.ph,
      organic_matter: parsed.organic_matter ?? prev.organic_matter,
      moisture: parsed.moisture ?? prev.moisture,
    }));
    const conv =
      parsed.conversionsApplied.length > 0
        ? ` (${parsed.conversionsApplied.join("; ")})`
        : "";
    setShcSummary(`Imported: ${parsed.extractedFields.join(", ")}${conv}`);
    setToast({
      message: txf("Imported {count} fields cleanly.", { count: parsed.extractedFields.length }),
      tone: "success",
    });
  };

  const handleFieldSelection = (fieldIdStr: string) => {
    const matched = fields.find((f) => String(f.id) === fieldIdStr);
    setForm((prev) => ({
      ...prev,
      field_id: fieldIdStr,
      farm_field: matched ? matched.field_name : prev.farm_field,
    }));
  };

  const handleSelectPhoto = (file: File) => {
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setToast({ message: tx("Please upload a JPEG or PNG image.", { hi: "कृपया JPEG या PNG फ़ोटो चुनें।" }), tone: "error" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setToast({ message: tx("Image must be 10 MB or smaller.", { hi: "फ़ोटो का आकार 10 MB से कम होना चाहिए।" }), tone: "error" });
      return;
    }
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(file);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setCameraOpen(false);
  };

  const handleRemovePhoto = () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
  };

  const handleSelectScreenFile = (file: File) => {
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setToast({ message: tx("Please upload a JPEG or PNG image.", { hi: "कृपया JPEG या PNG फ़ोटो चुनें।" }), tone: "error" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setToast({ message: tx("Image must be 10 MB or smaller.", { hi: "फ़ोटो का आकार 10 MB से कम होना चाहिए।" }), tone: "error" });
      return;
    }
    if (screenPreviewUrl) URL.revokeObjectURL(screenPreviewUrl);
    setScreenFile(file);
    setScreenPreviewUrl(URL.createObjectURL(file));
    setScreenCameraOpen(false);
    setScreenResult(null);
  };

  const validateStepOne = (): boolean => {
    if (!form.sample_code.trim() || form.sample_code.trim().length < 2) {
      setErrorMsg(tx("Please enter a Sample ID (at least 2 characters).", {
        hi: "कृपया कम से कम 2 अक्षरों का नमूना आईडी दर्ज करें।",
      }));
      return false;
    }
    setErrorMsg("");
    return true;
  };

  const parsedNumbers = useMemo(() => {
    const n = Number(form.nitrogen);
    const p = Number(form.phosphorus);
    const k = Number(form.potassium);
    const ph = Number(form.ph);
    const om = Number(form.organic_matter);
    const moisture = Number(form.moisture);
    return { n, p, k, ph, om, moisture };
  }, [form]);

  const validateStepTwo = (): boolean => {
    const { n, p, k, ph, om, moisture } = parsedNumbers;
    if (
      !form.nitrogen.trim() ||
      !form.phosphorus.trim() ||
      !form.potassium.trim() ||
      !form.ph.trim() ||
      !form.organic_matter.trim() ||
      !form.moisture.trim()
    ) {
      setErrorMsg(tx("Please fill in all six soil measurements before continuing.", {
        hi: "आगे बढ़ने से पहले कृपया सभी छह मिट्टी के मान दर्ज करें।",
      }));
      return false;
    }
    if ([n, p, k].some((v) => !Number.isFinite(v) || v < 0 || v > 2000)) {
      setErrorMsg(tx("Nitrogen, Phosphorus, and Potassium must be between 0 and 2000 mg/kg.", {
        hi: "नाइट्रोजन, फॉस्फोरस और पोटाश 0 से 2000 mg/kg के बीच होना चाहिए।",
      }));
      return false;
    }
    if (!Number.isFinite(ph) || ph < 0 || ph > 14) {
      setErrorMsg(tx("Soil pH must be between 0 and 14.", { hi: "मृदा pH 0 से 14 के बीच होना चाहिए।" }));
      return false;
    }
    if ([om, moisture].some((v) => !Number.isFinite(v) || v < 0 || v > 100)) {
      setErrorMsg(tx("Organic matter and moisture must be percentages between 0 and 100%.", {
        hi: "जैविक पदार्थ और नमी 0 से 100% के बीच होनी चाहिए।",
      }));
      return false;
    }
    setErrorMsg("");
    return true;
  };

  const handleSubmitAssessment = async () => {
    if (!validateStepOne() || !validateStepTwo()) return;
    setSubmitting(true);
    setErrorMsg("");
    try {
      const { n, p, k, ph, om, moisture } = parsedNumbers;
      const payload = {
        sample_code: form.sample_code.trim().toUpperCase(),
        farm_field: form.farm_field.trim() || null,
        field_id: form.field_id ? Number(form.field_id) : null,
        nitrogen: n,
        phosphorus: p,
        potassium: k,
        ph,
        organic_matter: om,
        moisture,
      };

      const created = await soilRecordsApi.create(payload);
      if (photoFile) {
        await soilImagesApi.upload(photoFile, created.id);
      }

      const [advRes, mlRes, assessRes] = await Promise.all([
        soilRecordsApi.advisory(created.id),
        mlApi.predictNutrientDeficiency({ nitrogen: n, phosphorus: p, potassium: k, ph, organic_matter: om, moisture }).catch(() => null),
        assessmentsApi.get(created.id).catch(() => null),
      ]);

      setSavedRecord(created);
      setAdvisory(advRes);
      setMlPrediction(mlRes);
      setFullAssessment(assessRes);
      setStep(3);
      setToast({
        message: tx("Saved to your farm history.", {
          hi: "आपके खेत के इतिहास में सहेजा गया।",
        }),
        tone: "success",
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tx("Failed to save your soil check. Please double-check the numbers and try again.", {
              hi: "मृदा जांच सहेजने में समस्या हुई। कृपया मान जांचकर पुनः प्रयास करें।",
            }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunPhotoScreen = async () => {
    if (!screenFile) return;
    setScreening(true);
    setErrorMsg("");
    try {
      const res = await assessmentsApi.screenImage(screenFile, screenTarget);
      setScreenResult(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tx("Smart photo check failed. Please upload a clear JPEG or PNG photo.", {
              hi: "फ़ोटो जांच विफल हुई। कृपया स्पष्ट JPEG या PNG फ़ोटो अपलोड करें।",
            }),
      );
    } finally {
      setScreening(false);
    }
  };

  const handleToggleSpeak = useCallback(async () => {
    if (speaking) {
      stopLocalizedAdvisory(audioRef);
      setSpeaking(false);
      return;
    }

    const { n, p, k, ph, om, moisture } = parsedNumbers;
    setSpeaking(true);
    setVoiceNote("");
    try {
      const result = await playLocalizedAdvisory({
        measurements: {
          nitrogen: n,
          phosphorus: p,
          potassium: k,
          ph,
          organic_matter: om,
          moisture,
        },
        language: lang,
        audioRef,
        onEnd: () => setSpeaking(false),
      });
      setSpokenScript(result.text);
      setVoiceNote(tx(result.noteKey));
    } catch {
      setSpeaking(false);
      setToast({
        message: tx("Voice playback is unavailable right now.", { hi: "अभी आवाज़ उपलब्ध नहीं है।" }),
        tone: "info",
      });
    }
  }, [speaking, parsedNumbers, lang, tx]);

  const resetAll = () => {
    handleRemovePhoto();
    setSavedRecord(null);
    setAdvisory(null);
    setMlPrediction(null);
    setFullAssessment(null);
    setErrorMsg("");
    setShcSummary(null);
    setStep(0);
    generateSampleCode();
  };

  const photoScreenStages: ImageStageItem[] = useMemo(() => {
    if (!screenResult) return [];
    const list: ImageStageItem[] = [
      {
        id: "original",
        label: tx("Original Photo", { hi: "मूल फ़ोटो" }),
        src: screenPreviewUrl,
        shows: tx("Original photograph uploaded or captured in the field.", { hi: "खेत से ली गई आपकी मूल फ़ोटो।" }),
        doesNotProve: tx("A photo alone cannot replace a chemical soil lab report.", {
          hi: "केवल फ़ोटो प्रयोगशाला रासायनिक जांच की जगह नहीं लेती।",
        }),
      },
    ];
    if (screenResult.previews?.corrected_data_url) {
      list.push({
        id: "corrected",
        label: tx("Lighting Balanced", { hi: "रोशनी संतुलित" }),
        src: screenResult.previews.corrected_data_url,
        shows: tx("Automatic lighting & soil focus adjustment to reduce sunlight glare.", {
          hi: "तेज़ धूप या छाया को कम करने के लिए स्वचालित रोशनी संतुलन।",
        }),
        doesNotProve: tx("Improves visual clarity for inspection, not chemical calibration.", {
          hi: "यह दृश्य स्पष्टता बढ़ाता है, रासायनिक माप नहीं।",
        }),
      });
    }
    if (screenResult.previews?.segmented_data_url) {
      list.push({
        id: "segmented",
        label: tx("Soil Focus View", { hi: "मिट्टी मुख्य दृश्य" }),
        src: screenResult.previews.segmented_data_url,
        shows: tx("Isolates the soil surface from background leaves or stones.", {
          hi: "पृष्ठभूमि से अलग की गई मुख्य मिट्टी सतह।",
        }),
        doesNotProve: tx("Focuses on surface area rather than subsurface root moisture.", {
          hi: "केवल ऊपरी सतह दिखाता है।",
        }),
      });
    }
    if (screenResult.previews?.gradcam_data_url) {
      list.push({
        id: "gradcam",
        label: tx("Soil Focus Map", { hi: "मृदा फ़ोकस मानचित्र" }),
        src: screenResult.previews.gradcam_data_url,
        badge:
          screenResult.target === "foliar"
            ? tx("Leaf Check Scan", { hi: "पत्ती जांच" })
            : tx("AI Soil Texture Scan", { hi: "AI बनावट स्कैन" }),
        shows: tx("Highlighted warm spots show which regions shaped the AI result.", {
          hi: "नारंगी/लाल क्षेत्र दिखाते हैं कि AI ने किन हिस्सों पर ध्यान दिया।",
        }),
        doesNotProve:
          screenResult.target === "foliar"
            ? tx("Leaf symptoms offer early clues; verify with a Soil Health Card before heavy fertilizing.", {
                hi: "पत्ती के लक्षण प्रारंभिक संकेत हैं; भारी उर्वरक से पहले मिट्टी जांच कराएं।",
              })
            : tx("Inspects soil grain texture; does not measure exact chemical mg/kg nutrients.", {
                hi: "यह मिट्टी कण की बनावट बताता है, रासायनिक mg/kg पोषक नहीं।",
              }),
      });
    }
    return list;
  }, [screenResult, screenPreviewUrl, tx]);

  const livePhStatus = useMemo(() => {
    const ph = Number(form.ph);
    if (!form.ph.trim() || !Number.isFinite(ph)) return null;
    if (ph < 6.0) return { label: "Acidic (< 6.0)", tone: "warning" as const };
    if (ph <= 7.5) return { label: "Optimal (6.0–7.5)", tone: "optimal" as const };
    return { label: "Alkaline (> 7.5)", tone: "warning" as const };
  }, [form.ph]);

  return (
    <DashboardLayout title={tx("Soil Check", { hi: "मृदा जांच", kn: "ಮಣ್ಣು ಪರೀಕ್ಷೆ", ta: "மண் ஆய்வு" })}>
      <div className="space-y-6">
        <PageHeader
          eyebrow={tx("Field Check", { hi: "खेत जांच" })}
          title={tx("Soil Health Check", { hi: "मृदा स्वास्थ्य जांच" })}
          subtitle={tx(
            "Enter lab values (or paste your Soil Health Card) step-by-step, or run a smart photo soil check.",
            {
              hi: "चरणबद्ध रूप से लैब मान दर्ज करें (या मृदा स्वास्थ्य कार्ड पेस्ट करें), या स्मार्ट फ़ोटो जांच करें।",
            },
          )}
          actions={
            <div className="inline-flex rounded-xl bg-[#111B15] p-1 border border-[#29372D] shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setMode("lab");
                  setErrorMsg("");
                }}
                className={`ss-btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
                  mode === "lab"
                    ? "bg-[#174B35] text-[#E8EEE8] border border-[#25A56A]/35"
                    : "text-[#9BA99F] hover:text-[#E8EEE8]"
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#C5A66A]" />
                <span>{tx("Lab Soil Check", { hi: "लैब मृदा जांच" })}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("photo");
                  setErrorMsg("");
                }}
                className={`ss-btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold ${
                  mode === "photo"
                    ? "bg-[#174B35] text-[#E8EEE8] border border-[#25A56A]/35"
                    : "text-[#9BA99F] hover:text-[#E8EEE8]"
                }`}
              >
                <Camera className="w-3.5 h-3.5 text-[#25A56A]" />
                <span>{tx("Smart Photo Check", { hi: "स्मार्ट फ़ोटो जांच" })}</span>
              </button>
            </div>
          }
        />

        {errorMsg && <ErrorState message={errorMsg} />}

        {mode === "lab" ? (
          <div className="space-y-6">
            <StepProgress
              steps={steps}
              currentStep={step}
              onStepClick={(idx) => {
                if (idx < 3) setStep(idx);
              }}
            />

            {/* STEP 1: Field Identification + SHC Import */}
            {step === 0 && (
              <div key="step-0" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ss-fade-up">
                <div className="lg:col-span-7 ss-card p-6 space-y-5">
                  <div>
                    <h2 className="text-lg font-semibold text-[#E8EEE8]">
                      {tx("Step 1 · Identify Your Sample & Field", { hi: "चरण 1 · नमूना और खेत चुनें" })}
                    </h2>
                    <p className="text-xs text-[#9BA99F] mt-1">
                      {tx("Give this test a Sample ID so you can find it later in Past Reports.", {
                        hi: "बाद में पिछली रिपोर्ट में आसानी से खोजने के लिए नमूना आईडी दें।",
                      })}
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="sample-code" className="text-xs font-semibold text-[#C7D4C9]">
                          {tx("Sample ID", { hi: "नमूना आईडी" })} <span className="text-[#E58A8A]">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={generateSampleCode}
                          className="text-[11px] font-semibold text-[#C5A66A] hover:text-[#DFC289]"
                        >
                          {tx("New ID", { hi: "नया आईडी" })}
                        </button>
                      </div>
                      <input
                        id="sample-code"
                        type="text"
                        required
                        value={form.sample_code}
                        onChange={(e) => setForm((prev) => ({ ...prev, sample_code: e.target.value }))}
                        placeholder="e.g. GJ-VAD-2026-001"
                        className="ss-input font-mono tabular-nums"
                      />
                    </div>

                    {fields.length > 0 && (
                      <div>
                        <label htmlFor="saved-field" className="block text-xs font-semibold text-[#C7D4C9] mb-1.5">
                          {tx("Pick a Saved Field (Optional)", { hi: "सहेजा गया खेत चुनें (वैकल्पिक)" })}
                        </label>
                        <select
                          id="saved-field"
                          value={form.field_id}
                          onChange={(e) => handleFieldSelection(e.target.value)}
                          className="ss-input"
                        >
                          <option value="">{tx("— Enter field name manually —", { hi: "— खेत का नाम लिखें —" })}</option>
                          {fields.map((f) => (
                            <option key={f.id} value={String(f.id)}>
                              {f.field_name} ({f.field_code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label htmlFor="farm-field" className="block text-xs font-semibold text-[#C7D4C9] mb-1.5">
                        {tx("Farm or Plot Name (Optional)", { hi: "खेत या प्लॉट का नाम (वैकल्पिक)" })}
                      </label>
                      <input
                        id="farm-field"
                        type="text"
                        value={form.farm_field}
                        onChange={(e) => setForm((prev) => ({ ...prev, farm_field: e.target.value }))}
                        placeholder="e.g. North Paddy Plot #2"
                        className="ss-input"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (validateStepOne()) setStep(1);
                      }}
                      className="ss-btn-tactile inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-sm font-semibold"
                    >
                      <span>{tx("Next: Enter Soil Values", { hi: "आगे: मिट्टी के मान दर्ज करें" })}</span>
                      <ArrowRight className="w-4 h-4 text-[#C5A66A]" />
                    </button>
                  </div>
                </div>

                {/* Discoverable Soil Health Card Auto-Fill */}
                <div className="lg:col-span-5 ss-card p-6 space-y-4 bg-[#17241C]">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#174B35]/70 border border-[#25A56A]/30 text-[#C5A66A] flex items-center justify-center shrink-0">
                      <ClipboardPaste className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#E8EEE8]">
                        {tx("Paste Your Soil Health Card", { hi: "मृदा स्वास्थ्य कार्ड पेस्ट करें" })}
                      </h3>
                      <p className="text-xs text-[#9BA99F] mt-0.5 leading-relaxed">
                        {tx("Have a lab SMS or PDF report? Paste the text here to fill in NPK, pH, Organic Matter, and Moisture automatically.", {
                          hi: "क्या आपके पास लैब रिपोर्ट या SMS है? यहाँ पेस्ट करें और सभी मान स्वतः भरें।",
                        })}
                      </p>
                    </div>
                  </div>

                  {!shcOpen ? (
                    <button
                      type="button"
                      onClick={() => setShcOpen(true)}
                      className="ss-btn-tactile w-full px-4 py-2.5 rounded-xl border border-[#29372D] bg-[#111B15] hover:border-[#25A56A]/50 hover:bg-[#15221A] text-xs font-semibold text-[#E8EEE8]"
                    >
                      {tx("Paste Lab Report Text", { hi: "लैब रिपोर्ट टेक्स्ट पेस्ट करें" })}
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <textarea
                        rows={5}
                        value={shcText}
                        onChange={(e) => setShcText(e.target.value)}
                        placeholder={`Sample ID: GJ-VAD-2026-001\nAvailable Nitrogen (N): 280 kg/ha\nAvailable Phosphorus (P): 22 kg/ha\nAvailable Potassium (K): 190 kg/ha\nSoil pH: 7.2\nOrganic Carbon (OC): 0.60%\nSoil Moisture: 21%`}
                        className="ss-input font-mono text-xs"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleParseShc}
                          className="ss-btn-tactile px-4 py-2 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs font-semibold"
                        >
                          {tx("Fill Values Automatically", { hi: "मान स्वतः भरें" })}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShcOpen(false);
                            setShcSummary(null);
                          }}
                          className="px-3 py-2 rounded-lg bg-[#111B15] border border-[#29372D] text-xs font-semibold text-[#9BA99F] hover:text-[#E8EEE8]"
                        >
                          {tx("Close", { hi: "बंद करें" })}
                        </button>
                      </div>
                    </div>
                  )}

                  {shcSummary && (
                    <div className="rounded-xl bg-[#123325] border border-[#25A56A]/35 p-3 text-xs text-[#E8EEE8]">
                      {shcSummary}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 2: Measurements */}
            {step === 1 && (
              <div key="step-1" className="ss-card p-6 space-y-6 ss-fade-up">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-[#E8EEE8]">
                      {tx("Step 2 · Enter Your Lab Numbers", { hi: "चरण 2 · लैब रिपोर्ट के मान भरें" })}
                    </h2>
                    <p className="text-xs text-[#9BA99F] mt-1">
                      {tx("Copy the six numbers from your soil test card below.", {
                        hi: "अपने मृदा परीक्षण कार्ड से नीचे छह मान दर्ज करें।",
                      })}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#9BA99F] mr-1">
                      {tx("Try an example:", { hi: "उदाहरण आज़माएं:" })}
                    </span>
                    {QUICK_FILL_EXAMPLES.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, ...ex.values }))}
                        className="px-2.5 py-1 rounded-lg bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-[11px] font-semibold text-[#C5A66A] transition-colors"
                      >
                        {ex.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Essential Soil Nutrients */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
                      {tx("Essential Soil Nutrients", { hi: "मुख्य मिट्टी पोषक तत्व (NPK)" })}
                    </h3>
                    <span className="text-xs text-[#9BA99F] font-medium">mg/kg</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-1.5">
                      <label htmlFor="nitrogen-input" className="block text-xs font-semibold text-[#E8EEE8]">
                        {tx("Nitrogen (N)", { hi: "नाइट्रोजन (N)" })} <span className="text-[#E58A8A]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="nitrogen-input"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min={0}
                          max={2000}
                          value={form.nitrogen}
                          onChange={(e) => setForm((prev) => ({ ...prev, nitrogen: e.target.value }))}
                          placeholder="e.g. 135"
                          className="ss-input pr-16 tabular-nums"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#9BA99F]">
                          mg/kg
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9BA99F]">
                        {tx("Nitrogen — helps leaves grow green and healthy", { hi: "पत्तियों को हरा और मजबूत बनाता है" })}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-1.5">
                      <label htmlFor="phosphorus-input" className="block text-xs font-semibold text-[#E8EEE8]">
                        {tx("Phosphorus (P)", { hi: "फॉस्फोरस (P)" })} <span className="text-[#E58A8A]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="phosphorus-input"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min={0}
                          max={2000}
                          value={form.phosphorus}
                          onChange={(e) => setForm((prev) => ({ ...prev, phosphorus: e.target.value }))}
                          placeholder="e.g. 45"
                          className="ss-input pr-16 tabular-nums"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#9BA99F]">
                          mg/kg
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9BA99F]">
                        {tx("Phosphorus — supports strong roots and flowering", { hi: "मजबूत जड़ों और फूलों के लिए आवश्यक" })}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-1.5">
                      <label htmlFor="potassium-input" className="block text-xs font-semibold text-[#E8EEE8]">
                        {tx("Potassium (K)", { hi: "पोटाशियम (K)" })} <span className="text-[#E58A8A]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="potassium-input"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min={0}
                          max={2000}
                          value={form.potassium}
                          onChange={(e) => setForm((prev) => ({ ...prev, potassium: e.target.value }))}
                          placeholder="e.g. 110"
                          className="ss-input pr-16 tabular-nums"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#9BA99F]">
                          mg/kg
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9BA99F]">
                        {tx("Potassium — strengthens stems and drought resilience", { hi: "फसल को मजबूत व सूखा-सहनशील बनाता है" })}
                      </p>
                    </div>
                  </div>
                </div>

                {/* pH, Organic Matter & Moisture */}
                <div className="space-y-3">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C5A66A]">
                    {tx("Soil Balance & Moisture", { hi: "मिट्टी संतुलन और नमी" })}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="ph-input" className="text-xs font-semibold text-[#E8EEE8]">
                          {tx("Soil pH (0–14)", { hi: "मृदा pH (0–14)" })} <span className="text-[#E58A8A]">*</span>
                        </label>
                        {livePhStatus && <StatusBadge label={livePhStatus.label} tone={livePhStatus.tone} />}
                      </div>
                      <div className="relative">
                        <input
                          id="ph-input"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min={0}
                          max={14}
                          value={form.ph}
                          onChange={(e) => setForm((prev) => ({ ...prev, ph: e.target.value }))}
                          placeholder="e.g. 6.8"
                          className="ss-input pr-12 tabular-nums"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#9BA99F]">
                          pH
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9BA99F]">
                        {tx("Soil pH — controls how easily roots absorb nutrients", { hi: "जड़ों द्वारा पोषक तत्व लेने में मदद करता है" })}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-1.5">
                      <label htmlFor="om-input" className="block text-xs font-semibold text-[#E8EEE8]">
                        {tx("Organic Matter", { hi: "जैविक पदार्थ" })} <span className="text-[#E58A8A]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="om-input"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min={0}
                          max={100}
                          value={form.organic_matter}
                          onChange={(e) => setForm((prev) => ({ ...prev, organic_matter: e.target.value }))}
                          placeholder="e.g. 3.2"
                          className="ss-input pr-10 tabular-nums"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#9BA99F]">
                          %
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9BA99F]">
                        {tx("Natural compost & humus richness (ideal 2.5% or higher)", { hi: "प्राकृतिक खाद और मिट्टी की उर्वरता (आदर्श ≥ 2.5%)" })}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-1.5">
                      <label htmlFor="moisture-input" className="block text-xs font-semibold text-[#E8EEE8]">
                        {tx("Soil Moisture", { hi: "मिट्टी की नमी" })} <span className="text-[#E58A8A]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="moisture-input"
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min={0}
                          max={100}
                          value={form.moisture}
                          onChange={(e) => setForm((prev) => ({ ...prev, moisture: e.target.value }))}
                          placeholder="e.g. 24"
                          className="ss-input pr-10 tabular-nums"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#9BA99F]">
                          %
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9BA99F]">
                        {tx("Water available in the soil for crops (ideal 18–35%)", { hi: "फसल की जड़ों के लिए उपलब्ध नमी (आदर्श 18–35%)" })}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#29372D]">
                  <button
                    type="button"
                    onClick={() => setStep(0)}
                    className="ss-btn-tactile inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-xs sm:text-sm font-semibold text-[#E8EEE8]"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>{tx("Back", { hi: "पीछे" })}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (validateStepTwo()) setStep(2);
                    }}
                    className="ss-btn-tactile inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs sm:text-sm font-semibold"
                  >
                    <span>{tx("Next: Optional Photo & Review", { hi: "आगे: फ़ोटो और समीक्षा" })}</span>
                    <ArrowRight className="w-4 h-4 text-[#C5A66A]" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Camera-Ready Photo & Review */}
            {step === 2 && (
              <div key="step-2" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start ss-fade-up">
                <div className="lg:col-span-7 ss-card p-6 space-y-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold text-[#E8EEE8]">
                        {tx("Step 3 · Add a Soil Photo (Optional)", {
                          hi: "चरण 3 · मिट्टी की फ़ोटो जोड़ें (वैकल्पिक)",
                        })}
                      </h2>
                      <p className="text-xs text-[#9BA99F] mt-1 leading-relaxed">
                        {tx("Adding a photo enables automatic lighting & soil focus adjustment plus a Smart Photo Soil Check.", {
                          hi: "फ़ोटो जोड़ने से स्वचालित रोशनी संतुलन और स्मार्ट फ़ोटो जांच जुड़ती है।",
                        })}
                      </p>
                    </div>
                    <StatusBadge label={tx("Optional", { hi: "वैकल्पिक" })} tone="neutral" />
                  </div>

                  {/* Daylight Tip Card */}
                  <div className="rounded-xl bg-[#123325]/60 border border-[#25A56A]/30 px-4 py-3 flex items-center gap-2.5 text-xs text-[#E8EEE8]">
                    <Sun className="w-4 h-4 text-[#C5A66A] shrink-0" />
                    <span className="font-medium">
                      {tx("Tip: Take the photo in daylight without harsh shadows.", {
                        hi: "सुझाव: बिना तेज़ छाया के दिन की रोशनी में स्पष्ट फ़ोटो लें।",
                      })}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCameraOpen(false)}
                      className={`ss-btn-tactile px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                        !cameraOpen
                          ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45"
                          : "bg-[#17241C] text-[#9BA99F] border-[#29372D]"
                      }`}
                    >
                      {tx("Choose Photo File", { hi: "फ़ोटो फ़ाइल चुनें" })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCameraOpen(true)}
                      className={`ss-btn-tactile px-3.5 py-2 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 ${
                        cameraOpen
                          ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45"
                          : "bg-[#17241C] text-[#9BA99F] border-[#29372D]"
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5 text-[#C5A66A]" />
                      <span>{tx("Take Live Photo", { hi: "कैमरे से फ़ोटो लें" })}</span>
                    </button>
                  </div>

                  {cameraOpen ? (
                    <CameraPanel
                      onCapture={handleSelectPhoto}
                      onClose={() => setCameraOpen(false)}
                    />
                  ) : (
                    <UploadPanel
                      file={photoFile}
                      previewUrl={photoPreviewUrl}
                      onSelectFile={handleSelectPhoto}
                      onRemoveFile={handleRemovePhoto}
                      title={tx("Drop or tap to add a soil photo", {
                        hi: "मिट्टी की फ़ोटो जोड़ने के लिए टैप करें",
                      })}
                      subtitle="JPEG or PNG · Max 10 MB"
                      hint={tx("Take the photo in daylight without harsh shadows", {
                        hi: "दिन की प्राकृतिक रोशनी में लें",
                      })}
                    />
                  )}
                </div>

                {/* Review Summary & Submit */}
                <div className="lg:col-span-5 ss-card p-6 space-y-5 bg-[#17241C]">
                  <div>
                    <h3 className="text-base font-semibold text-[#E8EEE8]">
                      {tx("Confirm Your Numbers", { hi: "अपने मानों की पुष्टि करें" })}
                    </h3>
                    <p className="text-xs text-[#9BA99F] mt-1">
                      {tx("Source: Your Lab Report", { hi: "स्रोत: आपकी लैब रिपोर्ट" })}
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-[#0D1410] border border-[#29372D] p-3">
                      <dt className="text-[#9BA99F]">Sample ID</dt>
                      <dd className="font-mono font-semibold text-[#C5A66A] mt-0.5 truncate tabular-nums">{form.sample_code}</dd>
                    </div>
                    <div className="rounded-lg bg-[#0D1410] border border-[#29372D] p-3">
                      <dt className="text-[#9BA99F]">Field Name</dt>
                      <dd className="font-semibold text-[#E8EEE8] mt-0.5 truncate">{form.farm_field || "—"}</dd>
                    </div>
                    <div className="rounded-lg bg-[#0D1410] border border-[#29372D] p-3">
                      <dt className="text-[#9BA99F]">Nitrogen (N)</dt>
                      <dd className="font-semibold text-[#E8EEE8] mt-0.5 tabular-nums">{form.nitrogen} mg/kg</dd>
                    </div>
                    <div className="rounded-lg bg-[#0D1410] border border-[#29372D] p-3">
                      <dt className="text-[#9BA99F]">Phosphorus (P)</dt>
                      <dd className="font-semibold text-[#E8EEE8] mt-0.5 tabular-nums">{form.phosphorus} mg/kg</dd>
                    </div>
                    <div className="rounded-lg bg-[#0D1410] border border-[#29372D] p-3">
                      <dt className="text-[#9BA99F]">Potassium (K)</dt>
                      <dd className="font-semibold text-[#E8EEE8] mt-0.5 tabular-nums">{form.potassium} mg/kg</dd>
                    </div>
                    <div className="rounded-lg bg-[#0D1410] border border-[#29372D] p-3">
                      <dt className="text-[#9BA99F]">pH / OM / Moisture</dt>
                      <dd className="font-semibold text-[#E8EEE8] mt-0.5 tabular-nums">
                        {form.ph} · {form.organic_matter}% · {form.moisture}%
                      </dd>
                    </div>
                  </dl>

                  <div className="rounded-xl bg-[#123325]/60 border border-[#25A56A]/30 p-3.5 text-xs text-[#C7D4C9] flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#25A56A]" />
                    <span>
                      {tx("We will match your lab values against healthy soil targets to build your fertilizer schedule and crop list.", {
                        hi: "हम आपके मानों का मिलान कर उर्वरक अनुसूची और फसल सूची तैयार करेंगे।",
                      })}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      disabled={submitting}
                      className="px-4 py-2.5 rounded-xl bg-[#111B15] border border-[#29372D] text-xs font-semibold text-[#E8EEE8] hover:bg-[#1A2920] disabled:opacity-60"
                    >
                      {tx("Edit Values", { hi: "मान बदलें" })}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSubmitAssessment()}
                      disabled={submitting}
                      className="ss-btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C5A66A] hover:bg-[#D2B67E] text-[#090E0B] text-sm font-bold disabled:opacity-60"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {submitting
                          ? tx("Building Your Plan...", { hi: "योजना तैयार हो रही है..." })
                          : tx("Get My Soil Plan", { hi: "मृदा योजना प्राप्त करें" })}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: Results */}
            {step === 3 && advisory && (
              <div key="step-3" className="space-y-5 ss-fade-up">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#6BD49E] bg-[#123325] border border-[#25A56A]/35 px-3.5 py-1.5 rounded-full">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{tx("Saved to your farm history", { hi: "आपके खेत के इतिहास में सहेजा गया" })}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={resetAll}
                      className="ss-btn-tactile inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] text-xs font-semibold text-[#E8EEE8]"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#C5A66A]" />
                      <span>{tx("Check Another Field", { hi: "दूसरा खेत जांचें" })}</span>
                    </button>
                    <Link
                      href="/records"
                      className="ss-btn-tactile inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/35 text-[#E8EEE8] text-xs font-semibold"
                    >
                      <span>{tx("Past Reports", { hi: "पिछली रिपोर्ट" })}</span>
                    </Link>
                  </div>
                </div>

                <SoilReportView
                  recordId={savedRecord?.id}
                  sampleCode={savedRecord?.sample_code || form.sample_code}
                  farmField={savedRecord?.farm_field || form.farm_field}
                  advisory={advisory}
                  mlPrediction={mlPrediction}
                  fullAssessment={fullAssessment}
                  measurements={{
                    nitrogen: parsedNumbers.n,
                    phosphorus: parsedNumbers.p,
                    potassium: parsedNumbers.k,
                    ph: parsedNumbers.ph,
                    organic_matter: parsedNumbers.om,
                    moisture: parsedNumbers.moisture,
                  }}
                  speaking={speaking}
                  voiceNote={voiceNote}
                  spokenScript={spokenScript}
                  onToggleSpeak={() => void handleToggleSpeak()}
                />
              </div>
            )}
          </div>
        ) : (
          /* SMART PHOTO SOIL CHECK WORKFLOW */
          <div className="space-y-6 ss-fade-up">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 ss-card p-6 space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-[#E8EEE8]">
                    {tx("Smart Photo Soil Check", { hi: "स्मार्ट फ़ोटो मृदा जांच" })}
                  </h2>
                  <p className="text-xs text-[#9BA99F] mt-1 leading-relaxed">
                    {tx("Upload a clear daylight photo of soil to check texture feel, or snap a crop leaf to look for visible nutrient signs.", {
                      hi: "बनावट जानने के लिए मिट्टी की फ़ोटो या पोषक संकेतों के लिए फसल की पत्ती की फ़ोटो अपलोड करें।",
                    })}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setScreenTarget("soil");
                      setScreenResult(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      screenTarget === "soil"
                        ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45"
                        : "bg-[#17241C] text-[#9BA99F] border-[#29372D] hover:text-[#E8EEE8]"
                    }`}
                  >
                    <Sprout className={`w-4 h-4 mb-1 ${screenTarget === "soil" ? "text-[#C5A66A]" : "text-[#25A56A]"}`} />
                    <span className="block text-xs font-semibold text-[#E8EEE8]">{tx("Soil Surface", { hi: "मिट्टी की सतह" })}</span>
                    <span className="block text-[11px] mt-0.5 text-[#9BA99F]">
                      Texture & humus sign
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScreenTarget("foliar");
                      setScreenResult(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      screenTarget === "foliar"
                        ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45"
                        : "bg-[#17241C] text-[#9BA99F] border-[#29372D] hover:text-[#E8EEE8]"
                    }`}
                  >
                    <Leaf className={`w-4 h-4 mb-1 ${screenTarget === "foliar" ? "text-[#C5A66A]" : "text-[#25A56A]"}`} />
                    <span className="block text-xs font-semibold text-[#E8EEE8]">{tx("Crop Leaf", { hi: "फसल की पत्ती" })}</span>
                    <span className="block text-[11px] mt-0.5 text-[#9BA99F]">
                      Leaf nutrient signs
                    </span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setScreenCameraOpen(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      !screenCameraOpen
                        ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45"
                        : "bg-[#17241C] text-[#9BA99F] border-[#29372D]"
                    }`}
                  >
                    {tx("Upload Photo", { hi: "फ़ोटो चुनें" })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreenCameraOpen(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 ${
                      screenCameraOpen
                        ? "bg-[#174B35] text-[#E8EEE8] border-[#25A56A]/45"
                        : "bg-[#17241C] text-[#9BA99F] border-[#29372D]"
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5 text-[#C5A66A]" />
                    <span>{tx("Live Camera", { hi: "कैमरा" })}</span>
                  </button>
                </div>

                {screenCameraOpen ? (
                  <CameraPanel
                    onCapture={handleSelectScreenFile}
                    onClose={() => setScreenCameraOpen(false)}
                  />
                ) : (
                  <UploadPanel
                    file={screenFile}
                    previewUrl={screenPreviewUrl}
                    onSelectFile={handleSelectScreenFile}
                    onRemoveFile={() => {
                      if (screenPreviewUrl) URL.revokeObjectURL(screenPreviewUrl);
                      setScreenFile(null);
                      setScreenPreviewUrl(null);
                      setScreenResult(null);
                    }}
                    title={
                      screenTarget === "foliar"
                        ? tx("Select or drop a crop leaf photo", { hi: "फसल की पत्ती की फ़ोटो चुनें" })
                        : tx("Select or drop a soil photo", { hi: "मिट्टी की फ़ोटो चुनें" })
                    }
                    hint={tx("Take the photo in daylight without harsh shadows", {
                      hi: "दिन की प्राकृतिक रोशनी में लें",
                    })}
                  />
                )}

                <button
                  type="button"
                  disabled={!screenFile || screening}
                  onClick={() => void handleRunPhotoScreen()}
                  className="ss-btn-tactile w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#C5A66A] hover:bg-[#D2B67E] text-[#090E0B] text-sm font-bold disabled:opacity-50"
                >
                  <Microscope className="w-4 h-4" />
                  <span>
                    {screening
                      ? tx("Checking Photo...", { hi: "फ़ोटो जांच हो रही है..." })
                      : tx("Run Smart Photo Check", { hi: "स्मार्ट फ़ोटो जांच चलाएं" })}
                  </span>
                </button>
              </div>

              <div className="lg:col-span-7 space-y-5">
                {screening ? (
                  <LoadingSkeleton variant="form" />
                ) : screenResult ? (
                  <div className="ss-card p-6 space-y-5">
                    <ImageViewer
                      stages={photoScreenStages}
                      title={tx("Smart Photo Inspection", { hi: "स्मार्ट फ़ोटो विश्लेषण" })}
                      subtitle={`${screenResult.width}×${screenResult.height}px`}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                      {screenResult.cnn_soil_classification?.available && (
                        <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#C5A66A]">AI Soil Texture Scan</span>
                            <StatusBadge label="SoilSense AI" tone="ml" />
                          </div>
                          <p className="text-xl font-bold text-[#E8EEE8]">
                            {screenResult.cnn_soil_classification.prediction}
                          </p>
                          {typeof screenResult.cnn_soil_classification.confidence === "number" && (
                            <p className="text-xs text-[#9BA99F] tabular-nums">
                              Confidence:{" "}
                              <strong className="text-[#E8EEE8]">{Math.round(screenResult.cnn_soil_classification.confidence * 100)}%</strong>
                            </p>
                          )}
                        </div>
                      )}

                      {screenResult.foliar_npk_classification?.available && (
                        <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#C5A66A]">Leaf Check Result</span>
                            <StatusBadge label="SoilSense AI" tone="ml" />
                          </div>
                          <p className="text-xl font-bold text-[#E8EEE8]">
                            {translateTerm(screenResult.foliar_npk_classification.prediction || "")}
                          </p>
                          {typeof screenResult.foliar_npk_classification.confidence === "number" && (
                            <p className="text-xs text-[#9BA99F] tabular-nums">
                              Confidence:{" "}
                              <strong className="text-[#E8EEE8]">{Math.round(screenResult.foliar_npk_classification.confidence * 100)}%</strong>
                            </p>
                          )}
                          {screenResult.foliar_npk_classification.agronomic_guidance && (
                            <p className="text-xs text-[#C7D4C9] pt-1">
                              {screenResult.foliar_npk_classification.agronomic_guidance.recommended_action}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-1.5">
                        <span className="text-xs font-semibold text-[#C5A66A]">Soil Surface Notes</span>
                        <p className="text-sm font-semibold text-[#E8EEE8]">
                          {screenResult.visual_analysis.texture.estimated_class}
                        </p>
                        <p className="text-xs text-[#9BA99F]">
                          {screenResult.visual_analysis.soil_tone.organic_matter_visual_indicator} · Lighting:{" "}
                          {screenResult.visual_analysis.texture.illumination}
                        </p>
                      </div>
                    </div>

                    <details className="rounded-xl bg-[#17241C] border border-[#29372D] px-4 py-3 group">
                      <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-[#9BA99F] hover:text-[#E8EEE8]">
                        <span>{tx("Technical Details (For Agronomists)", { hi: "तकनीकी विवरण (कृषि विशेषज्ञों के लिए)" })}</span>
                        <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                      </summary>
                      <p className="text-xs text-[#9BA99F] mt-2 leading-relaxed">{screenResult.scientific_note}</p>
                    </details>
                  </div>
                ) : (
                  <div className="ss-card p-8 sm:p-10 text-center space-y-3 bg-[#111B15]">
                    <div className="w-12 h-12 rounded-xl bg-[#174B35]/70 border border-[#25A56A]/30 text-[#C5A66A] flex items-center justify-center mx-auto">
                      <Microscope className="w-6 h-6" />
                    </div>
                    <h3 className="text-base font-semibold text-[#E8EEE8]">
                      {tx("Smart Photo Preview", { hi: "स्मार्ट फ़ोटो पूर्वावलोकन" })}
                    </h3>
                    <p className="text-xs text-[#9BA99F] max-w-md mx-auto leading-relaxed">
                      {tx(
                        "Add a photo on the left to see automatic lighting & soil focus adjustment along with our Soil Focus Map.",
                        {
                          hi: "स्वचालित रोशनी संतुलन और मिट्टी फ़ोकस मानचित्र देखने के लिए बाईं ओर फ़ोटो जोड़ें।",
                        },
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <Toast
        message={toast?.message ?? null}
        tone={toast?.tone}
        onClose={() => setToast(null)}
      />
    </DashboardLayout>
  );
}

export default function AnalysisPage() {
  return (
    <Suspense
      fallback={
        <DashboardLayout title="Soil Check">
          <LoadingSkeleton variant="form" />
        </DashboardLayout>
      }
    >
      <AnalysisWorkspace />
    </Suspense>
  );
}
