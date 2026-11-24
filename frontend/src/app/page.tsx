
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  Activity,
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  FileImage,
  FlaskConical,
  LayoutDashboard,
  Leaf,
  Menu,
  Plus,
  Search,
  Settings,
  Sprout,
  X,
  RefreshCw,
  Database,
} from "lucide-react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

interface SoilRecord {
  id: number;
  sample_code: string;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  organic_matter: number;
  moisture: number;
  created_at: string;
}

interface FormValues {
  sample_code: string;
  nitrogen: string;
  phosphorus: string;
  potassium: string;
  ph: string;
  organic_matter: string;
  moisture: string;
}

const initialValues: FormValues = {
  sample_code: "SOIL-2026-002",
  nitrogen: "120",
  phosphorus: "45",
  potassium: "80",
  ph: "6.5",
  organic_matter: "2.8",
  moisture: "35",
};

const fields: {
  key: keyof Omit<FormValues, "sample_code">;
  label: string;
  unit: string;
  placeholder: string;
  max?: number;
}[] = [
  {
    key: "nitrogen",
    label: "Nitrogen (N)",
    unit: "mg/kg",
    placeholder: "e.g. 120",
  },
  {
    key: "phosphorus",
    label: "Phosphorus (P)",
    unit: "mg/kg",
    placeholder: "e.g. 45",
  },
  {
    key: "potassium",
    label: "Potassium (K)",
    unit: "mg/kg",
    placeholder: "e.g. 80",
  },
  {
    key: "ph",
    label: "Soil pH",
    unit: "0–14",
    placeholder: "e.g. 6.5",
    max: 14,
  },
  {
    key: "organic_matter",
    label: "Organic matter",
    unit: "%",
    placeholder: "e.g. 2.8",
  },
  {
    key: "moisture",
    label: "Soil moisture",
    unit: "%",
    placeholder: "e.g. 35",
    max: 100,
  },
];

function formatDate(dateString: string) {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function Home() {
  const [values, setValues] = useState<FormValues>(initialValues);

  const [records, setRecords] = useState<SoilRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");

  const [today, setToday] = useState("");

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<
    "success" | "error" | "info"
  >("info");

  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const fileRef = useRef<HTMLInputElement>(null);

  // Fetch actual soil records from FastAPI / PostgreSQL.
  const fetchRecords = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/soil-records/`);

      if (!response.ok) {
        throw new Error("Unable to fetch soil records.");
      }

      const data: SoilRecord[] = await response.json();

      const sortedRecords = [...data].sort(
        (a, b) =>
          new Date(b.created_at).getTime() -
          new Date(a.created_at).getTime()
      );

      setRecords(sortedRecords);
    } catch (error) {
      console.error("Fetch error:", error);

      setMessage(
        "Unable to connect to FastAPI. Please check whether the backend is running."
      );

      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRecords();
  }, [fetchRecords]);

  // Release temporary browser image URLs.
  useEffect(() => {
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    };
  }, [preview]);

  // Image selection and validation.
  function handleImage(file?: File) {
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setMessage("Please select a JPG or PNG image.");
      setMessageType("error");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessage("Image size must be less than 10 MB.");
      setMessageType("error");
      return;
    }

    setImage(file);
    setPreview(URL.createObjectURL(file));

    setMessage(
      "Image selected successfully. It is currently available as a local preview only."
    );
    setMessageType("info");
  }

  function removeImage() {
    setImage(null);
    setPreview("");

    if (fileRef.current) {
      fileRef.current.value = "";
    }
  }

  // Save the laboratory measurements through FastAPI.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setMessage("");

    try {
      const payload = {
        sample_code: values.sample_code.trim(),
        nitrogen: Number(values.nitrogen),
        phosphorus: Number(values.phosphorus),
        potassium: Number(values.potassium),
        ph: Number(values.ph),
        organic_matter: Number(values.organic_matter),
        moisture: Number(values.moisture),
      };

      if (!payload.sample_code) {
        throw new Error("Please enter a sample identification code.");
      }

      if (
        Object.values(payload)
          .filter((value) => typeof value === "number")
          .some((value) => !Number.isFinite(value) || value < 0)
      ) {
        throw new Error("Please enter valid non-negative measurements.");
      }

      if (payload.ph > 14) {
        throw new Error("Soil pH must be between 0 and 14.");
      }

      if (payload.moisture > 100) {
        throw new Error("Soil moisture must be between 0 and 100%.");
      }

      const response = await fetch(`${API_URL}/api/soil-records/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let errorMessage = "Unable to save soil assessment.";

        try {
          const errorData = await response.json();

          if (typeof errorData.detail === "string") {
            errorMessage = errorData.detail;
          } else if (Array.isArray(errorData.detail)) {
            errorMessage = errorData.detail
              .map((item: { msg?: string }) => item.msg || "Invalid input")
              .join(", ");
          }
        } catch {
          // Keep the default error message.
        }

        throw new Error(errorMessage);
      }

      const savedRecord: SoilRecord = await response.json();

      setRecords((previous) =>
        [savedRecord, ...previous.filter(
          (record) => record.id !== savedRecord.id
        )].sort(
          (a, b) =>
            new Date(b.created_at).getTime() -
            new Date(a.created_at).getTime()
        )
      );

      setMessage(
        `Assessment ${savedRecord.sample_code} successfully saved to PostgreSQL!`
      );

      setMessageType("success");

      // Generate a new sample code for the next assessment.
      setValues({
        ...initialValues,
        sample_code: `SOIL-${new Date().getFullYear()}-${String(
          Date.now()
        ).slice(-4)}`,
      });

      removeImage();
    } catch (error) {
      console.error("Save error:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving."
      );

      setMessageType("error");
    } finally {
      setSaving(false);
    }
  }

  // Search actual database records.
  const filteredRecords = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    if (!search) return records;

    return records.filter((record) =>
      record.sample_code.toLowerCase().includes(search)
    );
  }, [records, searchTerm]);

  // Calculate dashboard statistics from real records.
  const averagePH =
    records.length > 0
      ? (
          records.reduce((total, record) => total + record.ph, 0) /
          records.length
        ).toFixed(1)
      : "—";

  const latestRecord = records[0];

  const stats = [
    {
      label: "Total soil records",
      value: String(records.length).padStart(2, "0"),
      note: "Retrieved from database",
      icon: FlaskConical,
      trend: "Live records",
    },
    {
      label: "Average soil pH",
      value: averagePH,
      note: "Across saved samples",
      icon: Activity,
      trend: records.length ? "Calculated" : "No data",
    },
    {
      label: "Nutrient parameters",
      value: "06",
      note: "Available for assessment",
      icon: Sprout,
      trend: "N · P · K + 3",
    },
    {
      label: "Image selected",
      value: image ? "01" : "00",
      note: "Local image preview",
      icon: Camera,
      trend: "Upload API pending",
    },
  ];

  return (
    <main className="min-h-screen bg-[#f6f8f3] text-[#24352b]">
      <div className="flex min-h-screen">

        {/* SIDEBAR */}
        <aside
          className={`${
            mobileMenu
              ? "fixed inset-y-0 left-0 z-50 flex"
              : "hidden"
          } w-64 shrink-0 flex-col border-r border-[#e7ecdf] bg-white px-5 py-6 md:flex`}
        >
          <div className="mb-10 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8f2e6] text-[#36784a]">
              <Sprout size={25} />
            </div>

            <div>
              <h1 className="text-lg font-bold tracking-tight">
                SoilSense <span className="text-[#438b55]">AI</span>
              </h1>
              <p className="text-xs text-[#849187]">
                Intelligent soil insights
              </p>
            </div>

            <button
              className="ml-auto md:hidden"
              onClick={() => setMobileMenu(false)}
              aria-label="Close menu"
            >
              <X />
            </button>
          </div>

          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#a0aaa0]">
            Workspace
          </p>

          <nav className="space-y-1">
            <a
              className="flex items-center gap-3 rounded-xl bg-[#edf5eb] px-3 py-3 text-sm font-semibold text-[#36784a]"
              href="#overview"
              onClick={() => setMobileMenu(false)}
            >
              <LayoutDashboard size={18} />
              Overview
            </a>

            <a
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#758278] hover:bg-[#f5f7f2]"
              href="#analysis"
              onClick={() => setMobileMenu(false)}
            >
              <FlaskConical size={18} />
              Soil analysis
            </a>

            <a
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#758278] hover:bg-[#f5f7f2]"
              href="#history"
              onClick={() => setMobileMenu(false)}
            >
              <Activity size={18} />
              Soil records
            </a>
          </nav>

          <p className="mb-3 mt-9 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#a0aaa0]">
            Preferences
          </p>

          <nav>
            <a
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#758278] hover:bg-[#f5f7f2]"
              href="#settings"
            >
              <Settings size={18} />
              Settings
            </a>
          </nav>

          <div className="mt-auto rounded-2xl bg-[#f2f6ed] p-4">
            <div className="mb-2 flex items-center gap-2 text-[#438b55]">
              <Leaf size={17} />
              <span className="text-xs font-bold">Grow smarter</span>
            </div>

            <p className="text-xs leading-5 text-[#778477]">
              Healthy soil is the foundation of a healthy harvest.
            </p>
          </div>

          <div className="mt-5 flex items-center gap-3 border-t border-[#edf0e9] pt-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e8eee3] text-sm font-bold text-[#52745a]">
              F
            </div>

            <div>
              <p className="text-sm font-semibold">Farmer workspace</p>
              <p className="text-xs text-[#929d92]">Demo account</p>
            </div>

            <ChevronDown className="ml-auto text-[#9aa59a]" size={16} />
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <section className="min-w-0 flex-1">

          {/* HEADER */}
          <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[#e8ede4] bg-white/90 px-5 backdrop-blur-md md:px-9">
            <div className="flex items-center gap-3">
              <button
                className="md:hidden"
                onClick={() => setMobileMenu(true)}
                aria-label="Open menu"
              >
                <Menu />
              </button>

              <div>
                <p className="text-xs text-[#8b978b]">
                  Workspace / Overview
                </p>
                <h2 className="text-lg font-bold">Soil dashboard</h2>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-2 rounded-xl border border-[#e9ede6] bg-[#fafbf8] px-3 py-2 text-xs text-[#879287] sm:flex">
                <Search size={15} />
                Search records below
              </div>

              <button
                onClick={() => void fetchRecords()}
                disabled={loading}
                className="rounded-xl border border-[#e9ede6] p-2.5 text-[#718071] hover:bg-[#f5f7f2] disabled:opacity-50"
                aria-label="Refresh records"
                title="Refresh database records"
              >
                <RefreshCw
                  size={18}
                  className={loading ? "animate-spin" : ""}
                />
              </button>

              <button
                className="relative rounded-xl border border-[#e9ede6] p-2.5 text-[#718071]"
                aria-label="Notifications"
              >
                <Bell size={18} />
              </button>

              <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-[#e8eee3] text-sm font-bold text-[#52745a] sm:flex">
                F
              </div>
            </div>
          </header>

          <div
            id="overview"
            className="mx-auto max-w-[1440px] space-y-7 p-5 md:p-9"
          >

            {/* WELCOME */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="mb-2 text-sm font-medium text-[#6c8a70]">
                  {new Date().toLocaleDateString("en-IN", {
                    weekday: "long",
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  }).toUpperCase()}
                </p>

                <h2 className="text-2xl font-bold tracking-tight md:text-3xl">
                  Good morning, Farmer <span>🌱</span>
                </h2>

                <p className="mt-2 text-sm text-[#879287]">
                  Monitor your soil health and make informed farming decisions.
                </p>
              </div>

              <a
                href="#analysis"
                className="inline-flex w-fit items-center gap-2 rounded-xl bg-[#34794a] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#28653c]"
              >
                <Plus size={17} />
                New soil analysis
              </a>
            </div>

            {/* DASHBOARD STATISTICS */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {stats.map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-[#e9eee5] bg-white p-5 shadow-[0_2px_12px_rgba(30,60,35,0.025)]"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-[#839083]">
                      {item.label}
                    </p>

                    <span className="rounded-xl bg-[#eff5ec] p-2.5 text-[#478254]">
                      <item.icon size={18} />
                    </span>
                  </div>

                  <p className="mt-4 text-3xl font-bold tracking-tight">
                    {loading && item.label !== "Nutrient parameters"
                      ? "..."
                      : item.value}
                  </p>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-[#9aa49a]">
                      {item.note}
                    </span>

                    <span className="text-[10px] font-semibold text-[#52865b]">
                      {item.trend}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* ASSESSMENT FORM AND INFORMATION */}
            <div className="grid gap-6 xl:grid-cols-[1.35fr_0.85fr]">

              {/* SOIL FORM */}
              <section
                id="analysis"
                className="rounded-2xl border border-[#e9eee5] bg-white p-5 shadow-[0_2px_12px_rgba(30,60,35,0.025)] md:p-7"
              >
                <div className="mb-6 flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#edf5eb] p-2 text-[#438653]">
                        <FlaskConical size={18} />
                      </span>

                      <h3 className="text-lg font-bold">
                        New soil assessment
                      </h3>
                    </div>

                    <p className="mt-2 text-xs text-[#8a968a]">
                      Enter laboratory values or select a soil image.
                    </p>
                  </div>

                  <span className="rounded-full bg-[#f1f5ed] px-3 py-1 text-[10px] font-semibold text-[#66806a]">
                    STEP 01 / 02
                  </span>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">

                  {/* SAMPLE ID */}
                  <div>
                    <label
                      htmlFor="sample_code"
                      className="mb-2 block text-sm font-semibold"
                    >
                      Sample identification
                    </label>

                    <input
                      id="sample_code"
                      value={values.sample_code}
                      onChange={(e) =>
                        setValues({
                          ...values,
                          sample_code: e.target.value,
                        })
                      }
                      required
                      maxLength={100}
                      className="w-full rounded-xl border border-[#e4eae0] bg-[#fbfcf9] px-4 py-3 text-sm outline-none transition focus:border-[#6eaa78] focus:ring-2 focus:ring-[#e6f1e4]"
                    />
                  </div>

                  {/* LABORATORY DETAILS */}
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <label className="text-sm font-semibold">
                        Soil laboratory details
                      </label>

                      <span className="text-[10px] text-[#9aa49a]">
                        Enter measured values
                      </span>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      {fields.map((field) => (
                        <div key={field.key}>
                          <label
                            htmlFor={field.key}
                            className="mb-2 flex items-center justify-between text-xs font-medium text-[#657466]"
                          >
                            <span>{field.label}</span>

                            <span className="text-[10px] text-[#a0aaa0]">
                              {field.unit}
                            </span>
                          </label>

                          <input
                            id={field.key}
                            type="number"
                            step="any"
                            min="0"
                            max={field.max}
                            required
                            value={values[field.key]}
                            onChange={(e) =>
                              setValues({
                                ...values,
                                [field.key]: e.target.value,
                              })
                            }
                            placeholder={field.placeholder}
                            className="w-full rounded-xl border border-[#e4eae0] bg-[#fbfcf9] px-4 py-3 text-sm outline-none transition focus:border-[#6eaa78] focus:ring-2 focus:ring-[#e6f1e4]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* IMAGE SELECTION */}
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <label className="text-sm font-semibold">
                        Soil image
                      </label>

                      <span className="text-[10px] text-[#9aa49a]">
                        Optional · JPG / PNG · Max 10 MB
                      </span>
                    </div>

                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png"
                      className="hidden"
                      onChange={(e) =>
                        handleImage(e.target.files?.[0])
                      }
                    />

                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleImage(e.dataTransfer.files?.[0]);
                      }}
                      onClick={() => fileRef.current?.click()}
                      className="cursor-pointer rounded-2xl border-2 border-dashed border-[#dce7d8] bg-[#fafcf8] p-5 text-center transition hover:border-[#7eae81] hover:bg-[#f4f8f0]"
                    >
                      {preview ? (
                        <div className="flex flex-col items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={preview}
                            alt="Selected soil sample"
                            className="max-h-48 rounded-xl object-contain"
                          />

                          <div className="flex items-center gap-2 text-xs font-semibold text-[#4b8153]">
                            <FileImage size={15} />
                            {image?.name}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeImage();
                            }}
                            className="text-xs text-red-500"
                          >
                            Remove image
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf3e7] text-[#4d8a56]">
                            <CloudUpload size={24} />
                          </div>

                          <p className="text-sm font-semibold">
                            Click to upload or drag and drop
                          </p>

                          <p className="mt-1 text-xs text-[#9aa49a]">
                            Upload a clear photograph of your soil sample
                          </p>
                        </>
                      )}
                    </div>

                    <p className="mt-2 text-[10px] text-[#9aa49a]">
                      Image preview is available. Server upload and AI image
                      analysis are not connected yet.
                    </p>
                  </div>

                  {/* SAVE BUTTON */}
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#34794a] px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#28653c] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Activity size={17} />
                    {saving
                      ? "Saving assessment..."
                      : "Save soil assessment details"}
                  </button>

                  {message && (
                    <p
                      role="status"
                      className={`rounded-xl p-3 text-xs leading-5 ${
                        messageType === "success"
                          ? "bg-[#edf7ed] text-[#34794a]"
                          : messageType === "error"
                            ? "bg-red-50 text-red-700"
                            : "bg-[#f1f6ed] text-[#4d7652]"
                      }`}
                    >
                      {message}
                    </p>
                  )}
                </form>
              </section>

              {/* RIGHT INFORMATION PANEL */}
              <div className="space-y-6">

                {/* SOIL INTELLIGENCE */}
                <section className="rounded-2xl bg-[#285f3b] p-6 text-white shadow-sm">
                  <div className="flex items-center gap-2 text-[#c5e1c3]">
                    <Leaf size={18} />

                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Soil intelligence
                    </span>
                  </div>

                  <h3 className="mt-5 text-xl font-bold leading-7">
                    Understand your soil. Improve your harvest.
                  </h3>

                  <p className="mt-3 text-sm leading-6 text-[#d0e2d0]">
                    Combine soil laboratory measurements and image analysis
                    to support better agricultural decisions.
                  </p>

                  <div className="mt-6 flex items-center justify-between rounded-xl bg-white/10 p-4">
                    <div>
                      <p className="text-xs text-[#c5e1c3]">
                        Analysis pipeline
                      </p>

                      <p className="mt-1 text-sm font-semibold">
                        Backend data connection
                      </p>
                    </div>

                    <Database size={25} className="text-[#c5e1c3]" />
                  </div>
                </section>

                {/* ASSESSMENT GUIDE */}
                <section className="rounded-2xl border border-[#e9eee5] bg-white p-6">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold">Assessment guide</h3>

                    <span className="rounded-lg bg-[#f0f5ed] p-2 text-[#54845a]">
                      <CheckCircle2 size={17} />
                    </span>
                  </div>

                  <div className="mt-5 space-y-4">
                    {[
                      [
                        "01",
                        "Enter soil test values",
                        "Add NPK, pH and other measurements.",
                      ],
                      [
                        "02",
                        "Select a soil image",
                        "Choose a clear image for future preprocessing.",
                      ],
                      [
                        "03",
                        "Save soil records",
                        "Store laboratory measurements in PostgreSQL.",
                      ],
                    ].map(([number, title, desc]) => (
                      <div key={number} className="flex gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff5ec] text-xs font-bold text-[#54845a]">
                          {number}
                        </span>

                        <div>
                          <p className="text-sm font-semibold">{title}</p>

                          <p className="mt-1 text-xs leading-5 text-[#929d92]">
                            {desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* LATEST NUTRIENT MEASUREMENTS */}
                <section className="rounded-2xl border border-[#e9eee5] bg-white p-6">
                  <h3 className="font-bold">Latest nutrient measurements</h3>

                  <p className="mt-1 text-xs text-[#9aa49a]">
                    Actual values from the latest saved soil record
                  </p>

                  {latestRecord ? (
                    <div className="mt-5 space-y-4">
                      {[
                        ["Nitrogen (N)", latestRecord.nitrogen, "mg/kg"],
                        ["Phosphorus (P)", latestRecord.phosphorus, "mg/kg"],
                        ["Potassium (K)", latestRecord.potassium, "mg/kg"],
                      ].map(([name, value, unit]) => (
                        <div
                          key={String(name)}
                          className="flex items-center justify-between border-b border-[#f0f2ed] pb-3 last:border-0"
                        >
                          <span className="text-xs font-medium text-[#647365]">
                            {name}
                          </span>

                          <span className="text-sm font-bold text-[#34794a]">
                            {value}{" "}
                            <span className="text-[10px] font-normal text-[#929d92]">
                              {unit}
                            </span>
                          </span>
                        </div>
                      ))}

                      <p className="text-[10px] text-[#929d92]">
                        Sample: {latestRecord.sample_code}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-5 text-sm text-[#929d92]">
                      {loading
                        ? "Loading measurements..."
                        : "Save a soil record to see its measurements here."}
                    </p>
                  )}
                </section>
              </div>
            </div>

            {/* RECENT RECORDS */}
            <section
              id="history"
              className="rounded-2xl border border-[#e9eee5] bg-white p-5 md:p-7"
            >
              <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-bold">Recent soil records</h3>

                  <p className="mt-1 text-xs text-[#929d92]">
                    Live records retrieved from the PostgreSQL database
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-[#e9ede6] bg-[#fafbf8] px-3 py-2">
                  <Search size={15} className="text-[#879287]" />

                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search sample ID..."
                    className="w-full bg-transparent text-xs outline-none sm:w-48"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#edf0e9] text-xs text-[#9aa49a]">
                      <th className="pb-3 font-medium">Sample ID</th>
                      <th className="pb-3 font-medium">Date</th>
                      <th className="pb-3 font-medium">pH value</th>
                      <th className="pb-3 font-medium">Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredRecords.map((record) => (
                      <tr
                        key={record.id}
                        className="border-b border-[#f0f2ed] last:border-0"
                      >
                        <td className="py-4 font-semibold">
                          {record.sample_code}
                        </td>

                        <td className="py-4 text-[#879287]">
                          {formatDate(record.created_at)}
                        </td>

                        <td className="py-4">{record.ph}</td>

                        <td className="py-4">
                          <span className="rounded-full bg-[#edf5eb] px-3 py-1 text-[10px] font-semibold text-[#4e8256]">
                            Recorded
                          </span>
                        </td>
                      </tr>
                    ))}

                    {filteredRecords.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-8 text-center text-sm text-[#929d92]"
                        >
                          {loading
                            ? "Loading soil records..."
                            : searchTerm
                              ? "No matching records found."
                              : "No soil records found. Save your first assessment."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <p className="text-[10px] text-[#a1aaa1]">
                  Showing {filteredRecords.length} of {records.length} records
                </p>

                <button
                  onClick={() => void fetchRecords()}
                  disabled={loading}
                  className="text-xs font-semibold text-[#478254] hover:text-[#285f3b] disabled:opacity-50"
                >
                  Refresh records
                </button>
              </div>
            </section>

            {/* FOOTER */}
            <footer className="pb-3 text-center text-xs text-[#a0aaa0]">
              SoilSense AI · AI-Powered Soil Analytics System · Project
              demonstration interface
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}
