"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Edit3,
  Globe,
  KeyRound,
  Layers,
  LogOut,
  Mail,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  UserRound,
} from "lucide-react";
import ConfirmationDialog from "../components/ConfirmationDialog";
import DashboardLayout from "../components/DashboardLayout";
import ErrorState from "../components/ErrorState";
import LanguagePicker from "../components/LanguagePicker";
import LoadingSkeleton from "../components/LoadingSkeleton";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import ThemeToggle from "../components/ThemeToggle";
import Toast, { ToastTone } from "../components/Toast";
import { AuthUser, SoilField, authApi, fieldsApi } from "../lib/api";
import { useI18n } from "../lib/i18n";

export default function SettingsPage() {
  const router = useRouter();
  const { tx, txf } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [fields, setFields] = useState<SoilField[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Add / Edit Farm Parcel form
  const [showAddField, setShowAddField] = useState(false);
  const [editingFieldId, setEditingFieldId] = useState<number | null>(null);
  const [fieldCode, setFieldCode] = useState("");
  const [fieldName, setFieldName] = useState("");
  const [farmName, setFarmName] = useState("");
  const [location, setLocation] = useState("");
  const [areaValue, setAreaValue] = useState("");
  const [areaUnit, setAreaUnit] = useState("acres");
  const [currentCrop, setCurrentCrop] = useState("");
  const [savingField, setSavingField] = useState(false);

  // Delete parcel dialog
  const [deleteFieldTarget, setDeleteFieldTarget] = useState<SoilField | null>(null);
  const [deletingField, setDeletingField] = useState(false);

  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);

  const loadProfile = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError("");
    try {
      const [meRes, fieldsRes] = await Promise.all([
        authApi.me(),
        fieldsApi.list().catch(() => []),
      ]);
      setUser(meRes);
      setFields(fieldsRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx("Unable to load account details.", { hi: "खाता विवरण लोड नहीं हो सका।" }),
      );
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProfile(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProfile]);

  const resetFieldForm = () => {
    setEditingFieldId(null);
    setFieldCode("");
    setFieldName("");
    setFarmName("");
    setLocation("");
    setAreaValue("");
    setAreaUnit("acres");
    setCurrentCrop("");
    setShowAddField(false);
  };

  const openEditField = (field: SoilField) => {
    setEditingFieldId(field.id);
    setFieldCode(field.field_code);
    setFieldName(field.field_name);
    setFarmName(field.farm_name || "");
    setLocation(field.location || "");
    setAreaValue(field.area_value ? String(field.area_value) : "");
    setAreaUnit(field.area_unit || "acres");
    setCurrentCrop(field.current_crop || "");
    setShowAddField(true);
  };

  const handleCreateField = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!editingFieldId && !fieldCode.trim()) || !fieldName.trim()) return;
    setSavingField(true);
    try {
      if (editingFieldId !== null) {
        const updated = await fieldsApi.update(editingFieldId, {
          field_name: fieldName.trim(),
          farm_name: farmName.trim() || undefined,
          location: location.trim() || undefined,
          area_value: areaValue ? Number(areaValue) : undefined,
          area_unit: areaUnit,
          current_crop: currentCrop.trim() || undefined,
        });
        setFields((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        resetFieldForm();
        setToast({
          message: tx("Farm parcel updated.", { hi: "खेत विवरण अपडेट हो गया।" }),
          tone: "success",
        });
      } else {
        const created = await fieldsApi.create({
          field_code: fieldCode.trim().toUpperCase(),
          field_name: fieldName.trim(),
          farm_name: farmName.trim() || undefined,
          location: location.trim() || undefined,
          area_value: areaValue ? Number(areaValue) : undefined,
          area_unit: areaUnit,
          current_crop: currentCrop.trim() || undefined,
        });
        setFields((prev) => [created, ...prev]);
        resetFieldForm();
        setToast({
          message: tx("Farm field saved.", { hi: "खेत विवरण सहेजा गया।" }),
          tone: "success",
        });
      }
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : tx("Failed to save farm parcel.", { hi: "खेत सहेजने में त्रुटि।" }),
        tone: "error",
      });
    } finally {
      setSavingField(false);
    }
  };

  const handleDeleteField = async () => {
    if (!deleteFieldTarget) return;
    setDeletingField(true);
    try {
      await fieldsApi.remove(deleteFieldTarget.id);
      setFields((prev) => prev.filter((f) => f.id !== deleteFieldTarget.id));
      setDeleteFieldTarget(null);
      setToast({ message: tx("Field parcel removed.", { hi: "खेत हटाया गया।" }), tone: "success" });
    } catch (err) {
      setToast({
        message: err instanceof Error ? err.message : tx("Failed to remove field.", { hi: "हटाने में समस्या।" }),
        tone: "error",
      });
    } finally {
      setDeletingField(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await authApi.logout();
    } catch {
      // Redirect even if cookie cleared
    }
    router.replace("/login");
  };

  const isAdmin = Boolean(user?.roles?.includes("ADMIN"));

  return (
    <DashboardLayout title={tx("Profile & Settings", { hi: "प्रोफ़ाइल और सेटिंग्स", kn: "ಪ್ರೊಫೈಲ್ ಮತ್ತು ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "சுயவிவரம் மற்றும் அமைப்புகள்" })}>
      <div className="space-y-6">
        <PageHeader
          eyebrow={tx("Account & Preferences", { hi: "खाता और प्राथमिकताएँ" })}
          title={tx("Profile, Farm Parcels & Settings", { hi: "प्रोफ़ाइल, खेत और सेटिंग्स" })}
          subtitle={tx("Manage your personal profile, farm field parcels, language, and account security.", {
            hi: "अपनी व्यक्तिगत प्रोफ़ाइल, खेत क्षेत्र, भाषा और खाता सुरक्षा प्रबंधित करें।",
          })}
        />

        {error && <ErrorState message={error} onRetry={() => void loadProfile()} />}

        {loading ? (
          <LoadingSkeleton variant="form" />
        ) : user ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Personal Profile & Security */}
            <div className="lg:col-span-5 space-y-6">
              <section className="ss-card overflow-hidden">
                <div className="ss-hero-banner bg-gradient-to-br from-[#0B140F] via-[#111B15] to-[#174B35]/80 text-[#E8EEE8] p-6 flex items-center gap-4 border-b border-[#29372D]">
                  <div className="w-14 h-14 rounded-xl bg-[#174B35] border border-[#C5A66A]/45 text-[#C5A66A] text-lg font-bold flex items-center justify-center shrink-0">
                    {user.full_name
                      .split(" ")
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase())
                      .join("") || "U"}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold truncate">{user.full_name}</h2>
                    <p className="text-xs text-[#9BA99F] flex items-center gap-1.5 mt-0.5 truncate">
                      <Mail className="w-3.5 h-3.5 text-[#25A56A] shrink-0" />
                      <span className="truncate">{user.email || "—"}</span>
                    </p>
                  </div>
                </div>

                <div className="p-5 space-y-3 text-xs">
                  <div className="flex items-center justify-between py-2 border-b border-[#29372D]">
                    <span className="text-[#9BA99F] flex items-center gap-2">
                      <UserRound className="w-4 h-4 text-[#C5A66A]" />
                      {tx("Account Role", { hi: "खाता भूमिका" })}
                    </span>
                    <StatusBadge label={user.roles.join(", ")} tone="optimal" />
                  </div>

                  <div className="flex items-center justify-between py-2 border-b border-[#29372D]">
                    <span className="text-[#9BA99F]">{tx("Email Verification", { hi: "ईमेल सत्यापन" })}</span>
                    <StatusBadge
                      label={user.is_email_verified ? tx("Verified", { hi: "सत्यापित" }) : tx("Pending", { hi: "लंबित" })}
                      tone={user.is_email_verified ? "optimal" : "warning"}
                    />
                  </div>

                  <div className="pt-2 flex flex-wrap gap-2.5">
                    <Link
                      href="/forgot-password"
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#17241C] hover:bg-[#1E2E24] border border-[#29372D] text-xs font-semibold text-[#E8EEE8] transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#C5A66A]" />
                      <span>{tx("Reset Password", { hi: "पासवर्ड बदलें" })}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2D1416] hover:bg-[#3A191C] border border-[#5B272A] text-xs font-semibold text-[#E58A8A] transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{tx("Sign Out", { hi: "साइन आउट" })}</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* Language & Voice Preference */}
              <section className="ss-card p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#174B35]/70 border border-[#25A56A]/30 text-[#C5A66A] flex items-center justify-center shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#E8EEE8]">
                      {tx("Language & Voice Advisory", { hi: "भाषा और आवाज़ प्राथमिकता" })}
                    </h3>
                    <p className="text-xs text-[#9BA99F] mt-0.5 leading-relaxed">
                      {tx("Choose your preferred interface language. Spoken soil advisories also adapt to this selection.", {
                        hi: "अपनी पसंदीदा भाषा चुनें। मृदा सलाह की आवाज़ भी इसी भाषा में चलेगी।",
                      })}
                    </p>
                  </div>
                </div>
                <div>
                  <LanguagePicker align="left" />
                </div>
              </section>

              {/* Light / Dark Appearance Preference */}
              <section className="ss-card p-6 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#174B35]/70 border border-[#25A56A]/30 text-[#C5A66A] flex items-center justify-center shrink-0">
                    <Sun className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#E8EEE8]">
                      {tx("Appearance")}
                    </h3>
                    <p className="text-xs text-[#9BA99F] mt-0.5 leading-relaxed">
                      {tx("Choose Light or Dark mode across every screen.")}
                    </p>
                  </div>
                </div>
                <ThemeToggle variant="cards" />
              </section>

              {/* Admin Console Access ONLY for ADMIN role */}
              {isAdmin && (
                <section className="ss-card p-6 space-y-3 border-[#C5A66A]/30 bg-[#17241C]">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-[#C5A66A]" />
                    <h3 className="text-sm font-semibold text-[#E8EEE8]">
                      {tx("Administrator Diagnostics & User Management", { hi: "एडमिन डायग्नोस्टिक्स और उपयोगकर्ता प्रबंधन" })}
                    </h3>
                  </div>
                  <p className="text-xs text-[#9BA99F] leading-relaxed">
                    {tx("Inspect ML model versions, storage health, database status, and role assignments inside the Admin Console.", {
                      hi: "ML मॉडल स्थिति, डेटाबेस स्वास्थ्य और उपयोगकर्ता भूमिकाएं देखें।",
                    })}
                  </p>
                  <Link
                    href="/admin/users"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs font-semibold transition-colors"
                  >
                    <span>{tx("Open Admin Console →", { hi: "एडमिन कंसोल खोलें →" })}</span>
                  </Link>
                </section>
              )}
            </div>

            {/* Right Column: Farm & Field Parcels */}
            <div className="lg:col-span-7 ss-card p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[#174B35]/70 border border-[#25A56A]/30 text-[#25A56A] flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-semibold text-[#E8EEE8]">
                      {tx("Farm & Field Parcels", { hi: "खेत और प्लॉट विवरण" })}
                    </h3>
                    <p className="text-xs text-[#9BA99F] mt-0.5">
                      {tx("Save your farm plots once so you can select them quickly during Soil Analysis and compare historical tests.", {
                        hi: "अपने खेत एक बार सहेजें ताकि जांच में तुरंत चुन सकें और इतिहास तुलना कर सकें।",
                      })}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (showAddField) resetFieldForm();
                    else setShowAddField(true);
                  }}
                  className="ss-btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#174B35] hover:bg-[#1E6044] border border-[#25A56A]/40 text-[#E8EEE8] text-xs font-semibold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C5A66A]" />
                  <span>{showAddField ? tx("Close Form", { hi: "फॉर्म बंद करें" }) : tx("Add Field Parcel", { hi: "खेत जोड़ें" })}</span>
                </button>
              </div>

              {showAddField && (
                <form
                  onSubmit={(e) => void handleCreateField(e)}
                  className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">
                        Field Code <span className="text-[#E58A8A]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        disabled={editingFieldId !== null}
                        value={fieldCode}
                        onChange={(e) => setFieldCode(e.target.value)}
                        placeholder="e.g. PLOT-NORTH-01"
                        className="ss-input font-mono disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">
                        Field Name <span className="text-[#E58A8A]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={fieldName}
                        onChange={(e) => setFieldName(e.target.value)}
                        placeholder="e.g. North Irrigated Plot"
                        className="ss-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Farm Name (Optional)</label>
                      <input
                        type="text"
                        value={farmName}
                        onChange={(e) => setFarmName(e.target.value)}
                        placeholder="e.g. Green Valley Farm"
                        className="ss-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Village / Location (Optional)</label>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="e.g. Vadodara, Gujarat"
                        className="ss-input"
                      />
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Area (Optional)</label>
                        <input
                          type="number"
                          step="0.1"
                          min={0.1}
                          value={areaValue}
                          onChange={(e) => setAreaValue(e.target.value)}
                          placeholder="2.5"
                          className="ss-input tabular-nums"
                        />
                      </div>
                      <div className="w-28">
                        <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Unit</label>
                        <select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value)} className="ss-input">
                          <option value="acres">acres</option>
                          <option value="hectares">hectares</option>
                          <option value="sq_m">sq_m</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#C7D4C9] mb-1">Current Crop (Optional)</label>
                      <input
                        type="text"
                        value={currentCrop}
                        onChange={(e) => setCurrentCrop(e.target.value)}
                        placeholder="e.g. Wheat / Paddy"
                        className="ss-input"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={savingField}
                      className="px-4 py-2 rounded-lg bg-[#C5A66A] hover:bg-[#D2B67E] text-[#090E0B] text-xs font-bold disabled:opacity-60"
                    >
                      {savingField ? tx("Saving...", { hi: "सहेज रहा है..." }) : tx("Save Parcel", { hi: "खेत सहेजें" })}
                    </button>
                  </div>
                </form>
              )}

              {fields.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#29372D] bg-[#0D1410] p-6 text-center text-xs text-[#9BA99F]">
                  {tx("No saved farm parcels yet. Add your first field parcel above to link future soil tests.", {
                    hi: "अभी कोई खेत सहेजा नहीं गया है। भविष्य के परीक्षणों को जोड़ने के लिए ऊपर खेत जोड़ें।",
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  {fields.map((field) => (
                    <div
                      key={field.id}
                      className="rounded-xl border border-[#29372D] bg-[#17241C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[#E8EEE8]">{field.field_name}</span>
                          <span className="px-2 py-0.5 rounded-md bg-[#090E0B] border border-[#29372D] text-[#C5A66A] font-mono text-[11px] font-semibold">
                            {field.field_code}
                          </span>
                          <StatusBadge label={`${field.record_count} tests`} tone="neutral" />
                        </div>
                        <p className="text-xs text-[#9BA99F]">
                          {[
                            field.farm_name,
                            field.location,
                            field.area_value ? `${field.area_value} ${field.area_unit || "acres"}` : null,
                            field.current_crop ? `Crop: ${field.current_crop}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "Saved parcel"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditField(field)}
                          title={tx("Edit parcel", { hi: "खेत संपादित करें" })}
                          aria-label={`Edit field ${field.field_name}`}
                          className="p-2 rounded-lg bg-[#111B15] hover:bg-[#1E2E24] border border-[#29372D] text-[#E8EEE8] transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteFieldTarget(field)}
                          title={tx("Remove parcel", { hi: "खेत हटाएं" })}
                          aria-label={`Delete field ${field.field_name}`}
                          className="p-2 rounded-lg bg-[#111B15] hover:bg-[#2D1416] border border-[#29372D] hover:border-[#5B272A] text-[#E58A8A] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <ConfirmationDialog
        open={Boolean(deleteFieldTarget)}
        title={tx("Remove Field Parcel?", { hi: "खेत विवरण हटाएं?" })}
        description={
          deleteFieldTarget
            ? txf('Remove "{name}" ({code}) from saved parcels? Existing soil records remain safe.', {
                name: deleteFieldTarget.field_name,
                code: deleteFieldTarget.field_code,
              })
            : ""
        }
        confirmLabel={tx("Remove Parcel", { hi: "खेत हटाएं" })}
        cancelLabel={tx("Cancel", { hi: "रद्द करें" })}
        busy={deletingField}
        onConfirm={() => void handleDeleteField()}
        onCancel={() => setDeleteFieldTarget(null)}
      />

      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={() => setToast(null)} />
    </DashboardLayout>
  );
}
