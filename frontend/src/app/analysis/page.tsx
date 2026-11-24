"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Camera, CloudUpload, ImageIcon, Save } from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import CameraCapture from "../components/CameraCapture";
import { soilImagesApi, soilRecordsApi } from "../lib/api";

const initial = {
  sample_code: "",
  farm_field: "",
  nitrogen: "",
  phosphorus: "",
  potassium: "",
  ph: "",
  organic_matter: "",
  moisture: "",
};

export default function AnalysisPage() {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [progress, setProgress] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const fallbackRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function selectFile(selected?: File) {
    if (!selected) return;
    setMessage("");
    setSuccess(false);
    if (!["image/jpeg", "image/png"].includes(selected.type)) {
      setMessage("Please select a JPEG or PNG image.");
      setSuccess(false);
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setMessage("Image size must be 10 MB or less.");
      setSuccess(false);
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  }

  function validate() {
    const next: Record<string, string> = {};
    if (values.sample_code.trim().length < 2) next.sample_code = "Enter a sample ID of at least 2 characters.";
    ["nitrogen", "phosphorus", "potassium", "ph", "organic_matter", "moisture"].forEach((key) => {
      if (values[key as keyof typeof values].trim() === "") next[key] = "This value is required.";
    });
    ["nitrogen", "phosphorus", "potassium", "organic_matter"].forEach((key) => {
      if (values[key as keyof typeof values] !== "" && Number(values[key as keyof typeof values]) < 0) next[key] = "Value cannot be negative.";
    });
    if (values.ph !== "" && (Number(values.ph) < 0 || Number(values.ph) > 14)) next.ph = "pH must be between 0 and 14.";
    if (values.moisture !== "" && (Number(values.moisture) < 0 || Number(values.moisture) > 100)) next.moisture = "Moisture must be between 0 and 100%.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setMessage("");
    setSuccess(false);
    try {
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
      if (file) {
        try {
          await soilImagesApi.upload(file, record.id, setProgress);
          setMessage(`Assessment ${record.sample_code} and its soil image were saved successfully.`);
        } catch (imageError) {
          setMessage(`The soil record was saved, but the image failed: ${imageError instanceof Error ? imageError.message : "Unknown upload error"}`);
          setSuccess(false);
          setSaving(false);
          return;
        }
      } else {
        setMessage(`Assessment ${record.sample_code} was saved successfully.`);
      }
      setSuccess(true);
      setValues(initial);
      setFile(null);
      setPreview("");
      setProgress(0);
      setErrors({});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save the soil assessment.");
      setSuccess(false);
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    ["nitrogen", "Nitrogen (N)", "mg/kg", "e.g. 120", 2000],
    ["phosphorus", "Phosphorus (P)", "mg/kg", "e.g. 45", 2000],
    ["potassium", "Potassium (K)", "mg/kg", "e.g. 80", 2000],
    ["ph", "Soil pH", "0–14", "e.g. 6.5", 14],
    ["organic_matter", "Organic matter", "%", "e.g. 2.8", 100],
    ["moisture", "Moisture content", "%", "e.g. 35", 100],
  ] as const;

  return (
    <DashboardLayout>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#738174]">Field assessment</p>
        <h1 className="mt-1 text-2xl font-bold">New soil analysis</h1>
      </div>

      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-4 md:p-6">
          <h2 className="font-bold">Laboratory measurements</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Sample ID *
              <input value={values.sample_code} onChange={(e) => setValues({ ...values, sample_code: e.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe6da] px-3 py-3 outline-none focus:border-[#4b8a58]" />
              {errors.sample_code && <span className="mt-1 block text-xs text-red-600">{errors.sample_code}</span>}
            </label>
            <label className="text-sm font-medium">
              Farm / Field name
              <input value={values.farm_field} onChange={(e) => setValues({ ...values, farm_field: e.target.value })} className="mt-2 w-full rounded-xl border border-[#dfe6da] px-3 py-3 outline-none focus:border-[#4b8a58]" />
            </label>
            {fields.map(([key, label, unit, placeholder, max]) => (
              <label key={key} className="text-sm font-medium">
                <span className="flex justify-between"><span>{label} *</span><span className="text-xs text-[#879287]">{unit}</span></span>
                <input type="number" min={0} max={max} step="any" value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} placeholder={placeholder} className="mt-2 w-full rounded-xl border border-[#dfe6da] px-3 py-3 outline-none focus:border-[#4b8a58]" />
                {errors[key] && <span className="mt-1 block text-xs text-red-600">{errors[key]}</span>}
                {key === "organic_matter" && values[key] === "0" && <span className="mt-1 block text-xs text-amber-700">0% is unusual; please double-check the result.</span>}
                {["nitrogen", "phosphorus", "potassium"].includes(key) && Number(values[key]) > 500 && <span className="mt-1 block text-xs text-amber-700">This value is unusual for the current mg/kg input; verify the unit.</span>}
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#e2e8dd] bg-white p-4 md:p-6">
          <h2 className="font-bold">Soil image</h2>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => selectFile(e.target.files?.[0])} />
          <input ref={fallbackRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => selectFile(e.target.files?.[0])} />

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setCameraOpen((open) => !open)} className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe6da] px-3 py-3 text-sm font-semibold"><Camera size={17} /> Live camera</button>
            <button type="button" onClick={() => fallbackRef.current?.click()} className="rounded-xl border border-[#dfe6da] px-3 py-3 text-sm font-semibold">Mobile capture</button>
          </div>

          {cameraOpen && (
            <div className="mt-4">
              <CameraCapture
                onCapture={(captured) => {
                  selectFile(captured);
                  setCameraOpen(false);
                }}
                onClose={() => setCameraOpen(false)}
              />
            </div>
          )}

          <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); selectFile(event.dataTransfer.files?.[0]); }} onClick={() => !preview && fileRef.current?.click()} className="mt-4 cursor-pointer rounded-xl border-2 border-dashed border-[#dbe4d5] p-4 text-center">
            {preview ? (
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="Selected soil sample" className="mx-auto max-h-72 w-full rounded-lg object-contain" />
                <div className="mt-3 flex justify-center gap-3">
                  <button type="button" onClick={(event) => { event.stopPropagation(); fileRef.current?.click(); }} className="text-xs font-semibold text-[#34794a]">Replace</button>
                  <button type="button" onClick={(event) => { event.stopPropagation(); setFile(null); setPreview(""); setProgress(0); }} className="text-xs font-semibold text-red-600">Remove</button>
                </div>
              </div>
            ) : (
              <div className="py-8">
                <CloudUpload className="mx-auto text-[#66856a]" />
                <p className="mt-3 text-sm font-semibold">Choose or drag a JPEG / PNG</p>
                <p className="mt-1 text-xs text-[#8a968a]">Maximum 10 MB</p>
              </div>
            )}
          </div>

          {progress > 0 && (
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs"><span>Upload progress</span><span>{progress}%</span></div>
              <div className="h-2 rounded-full bg-[#edf1ea]"><div className="h-2 rounded-full bg-[#4b8a58]" style={{ width: `${progress}%` }} /></div>
            </div>
          )}

          {message && <p role="status" className={`mt-4 rounded-xl p-3 text-sm ${success ? "bg-[#edf5eb] text-[#34794a]" : "bg-red-50 text-red-700"}`}>{message}</p>}

          <button type="submit" disabled={saving} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#34794a] px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-60">
            {saving ? <ImageIcon size={17} /> : <Save size={17} />}
            {saving ? "Saving assessment..." : "Save soil assessment"}
          </button>
        </section>
      </form>

      <section className="mt-6 grid gap-4 rounded-2xl border border-[#e2e8dd] bg-white p-5 md:grid-cols-3">
        {[
          ["Nitrogen", "Supports leaf growth and chlorophyll formation."],
          ["Phosphorus", "Supports root development and energy transfer."],
          ["Potassium", "Supports water regulation and stress tolerance."],
          ["Soil pH", "Measures acidity or alkalinity and nutrient availability."],
          ["Organic matter", "Indicates decomposed material that improves soil structure."],
          ["Moisture", "Describes water available in the soil at measurement time."],
        ].map(([title, description]) => (
          <article key={title} className="border-l-2 border-[#93b79a] pl-3">
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="mt-1 text-xs leading-5 text-[#758176]">{description}</p>
          </article>
        ))}
      </section>
    </DashboardLayout>
  );
}
