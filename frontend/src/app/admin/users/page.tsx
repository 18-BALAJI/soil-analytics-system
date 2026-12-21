"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Database,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserRoundCog,
  Users,
} from "lucide-react";
import DashboardLayout from "../../components/DashboardLayout";
import PageHeader from "../../components/PageHeader";
import {
  API_URL,
  AuthUser,
  ManagedUser,
  MlModelStatus,
  adminApi,
  authApi,
  getHealth,
  mlApi,
} from "../../lib/api";
import { useI18n } from "../../lib/i18n";

const roles = ["FARMER", "AGRONOMIST", "ADMIN"] as const;

export default function AdminUsersPage() {
  const { tx } = useI18n();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [actor, setActor] = useState<AuthUser | null>(null);
  const [health, setHealth] = useState<{
    status: string;
    database: string;
    storage?: string;
    migration_head?: string | null;
  } | null>(null);
  const [mlStatus, setMlStatus] = useState<MlModelStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const current = await authApi.me();
      setActor(current);
      if (!current.roles.includes("ADMIN")) {
        return;
      }
      const [result, healthRes, mlRes] = await Promise.all([
        adminApi.users(),
        getHealth().catch(() => null),
        mlApi.status().catch(() => null),
      ]);
      setUsers(result.users);
      setHealth(healthRes);
      setMlStatus(mlRes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load admin console.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  async function changeRole(user: ManagedUser, role: (typeof roles)[number]) {
    setSaving(user.id);
    setError("");
    setNotice("");
    try {
      await adminApi.setRole(user.id, role);
      setNotice(`Role updated for ${user.full_name}.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update role.");
    } finally {
      setSaving(null);
    }
  }

  async function toggleActive(user: ManagedUser) {
    setSaving(user.id);
    setError("");
    setNotice("");
    try {
      await adminApi.setActive(user.id, !user.is_active);
      setNotice(`${user.full_name} is now ${user.is_active ? "deactivated" : "active"}.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update account state.");
    } finally {
      setSaving(null);
    }
  }

  if (!loading && actor && !actor.roles.includes("ADMIN")) {
    return (
      <DashboardLayout title="Admin Console">
        <div className="mx-auto max-w-md ss-card p-7 text-center space-y-4">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-[#2A1F0E] border border-[#5B441C] text-[#E8BA67]">
            <ShieldAlert size={24} />
          </span>
          <h2 className="text-lg font-semibold text-[#E8EEE8]">
            {tx("Administrator access required")}
          </h2>
          <p className="text-xs text-[#9BA99F] leading-relaxed">
            {tx("This workspace management area is reserved for authorized administrators.")}
          </p>
          <Link
            href="/dashboard"
            className="ss-btn-tactile inline-flex items-center justify-center rounded-xl bg-[#174B35] border border-[#25A56A]/40 px-5 py-2.5 text-xs font-semibold text-[#E8EEE8]"
          >
            {tx("Back to Home")}
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title={tx("Admin Console")}>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Administration"
          title={tx("Workspace accounts")}
          subtitle="Review verified accounts, assign application roles, and inspect system status."
          actions={
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              className="ss-btn-tactile inline-flex items-center gap-2 rounded-lg border border-[#29372D] bg-[#17241C] px-3.5 py-2 text-xs font-semibold text-[#E8EEE8] hover:bg-[#1E2E24]"
            >
              <RefreshCw size={14} className={loading ? "animate-spin text-[#C5A66A]" : "text-[#C5A66A]"} />
              <span>Refresh</span>
            </button>
          }
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="ss-card p-4">
            <p className="flex items-center gap-2 text-xs font-medium text-[#9BA99F]">
              <Users size={15} className="text-[#25A56A]" /> {tx("Accounts")}
            </p>
            <p className="mt-2 text-2xl font-bold text-[#E8EEE8] tabular-nums">{users.length}</p>
          </div>
          <div className="ss-card p-4">
            <p className="flex items-center gap-2 text-xs font-medium text-[#9BA99F]">
              <ShieldCheck size={15} className="text-[#C5A66A]" /> {tx("Administrators")}
            </p>
            <p className="mt-2 text-2xl font-bold text-[#E8EEE8] tabular-nums">
              {users.filter((user) => user.roles.includes("ADMIN")).length}
            </p>
          </div>
          <div className="ss-card p-4">
            <p className="flex items-center gap-2 text-xs font-medium text-[#9BA99F]">
              <Shield size={15} className="text-[#25A56A]" /> {tx("Active accounts")}
            </p>
            <p className="mt-2 text-2xl font-bold text-[#E8EEE8] tabular-nums">
              {users.filter((user) => user.is_active).length}
            </p>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-[#5B272A] bg-[#2D1416] px-4 py-3 text-sm text-[#F5D0D0]"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="rounded-xl border border-[#25A56A]/40 bg-[#123325] px-4 py-3 text-sm text-[#E8EEE8]"
          >
            {notice}
          </p>
        )}

        {/* Users Table */}
        <div className="ss-card overflow-hidden">
          <div className="border-b border-[#29372D] px-5 py-4 flex items-center gap-2.5">
            <UserRoundCog size={16} className="text-[#C5A66A]" />
            <h3 className="text-sm font-semibold text-[#E8EEE8]">
              {tx("Users and permissions")}
            </h3>
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-[#9BA99F]">
              {tx("Loading account...")}
            </div>
          ) : users.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#9BA99F]">
              No user accounts were found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-[#0D1410] text-[11px] font-semibold uppercase tracking-wider text-[#9BA99F]">
                  <tr>
                    <th className="px-5 py-3">{tx("Name")}</th>
                    <th className="px-4 py-3">{tx("Verified")}</th>
                    <th className="px-4 py-3">{tx("Role")}</th>
                    <th className="px-4 py-3">{tx("Status")}</th>
                    <th className="px-5 py-3 text-right">{tx("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#29372D]">
                  {users.map((user) => {
                    const verified = user.is_email_verified;
                    const own = actor?.id === user.id;
                    return (
                      <tr key={user.id} className="hover:bg-[#17241C]/60 transition-colors">
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#E8EEE8]">
                            {user.full_name}
                            {own && (
                              <span className="ml-2 text-[10px] font-semibold text-[#C5A66A]">
                                YOU
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs text-[#9BA99F]">
                            {user.email || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              verified
                                ? "bg-[#123325] border-[#25A56A]/35 text-[#6BD49E]"
                                : "bg-[#2A1F0E] border-[#5B441C] text-[#E8BA67]"
                            }`}
                          >
                            {verified ? tx("Verified") : tx("Pending")}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            value={user.roles[0] || "FARMER"}
                            disabled={own || saving === user.id}
                            onChange={(event) =>
                              void changeRole(
                                user,
                                event.target.value as (typeof roles)[number],
                              )
                            }
                            className="rounded-lg border border-[#29372D] bg-[#0D1410] px-2.5 py-1.5 text-xs font-medium text-[#E8EEE8] disabled:opacity-50"
                          >
                            {roles.map((role) => (
                              <option key={role}>{role}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs ${
                              user.is_active ? "text-[#6BD49E]" : "text-[#9BA99F]"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                user.is_active ? "bg-[#25A56A]" : "bg-[#7D8C82]"
                              }`}
                            />
                            {user.is_active ? tx("Active") : tx("Inactive")}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={own || saving === user.id}
                            onClick={() => void toggleActive(user)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#E8EEE8] bg-[#17241C] border border-[#29372D] hover:bg-[#1E2E24] disabled:opacity-40"
                          >
                            {saving === user.id
                              ? "..."
                              : user.is_active
                              ? tx("Deactivate")
                              : tx("Activate")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Admin-Only Technical Diagnostics */}
        {actor?.roles.includes("ADMIN") && (
          <div className="grid gap-5 md:grid-cols-2">
            <section className="ss-card p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#E8EEE8]">
                <Server size={16} className="text-[#C5A66A]" />
                Infrastructure Diagnostics
              </h3>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-[#29372D]">
                  <dt className="flex items-center gap-1.5 text-[#9BA99F]">
                    <Activity size={13} /> Backend FastAPI
                  </dt>
                  <dd className="font-semibold text-[#6BD49E]">
                    {health?.status || "unknown"}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#29372D]">
                  <dt className="flex items-center gap-1.5 text-[#9BA99F]">
                    <Database size={13} /> PostgreSQL
                  </dt>
                  <dd className="font-semibold text-[#6BD49E]">
                    {health?.database || "unknown"}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#29372D]">
                  <dt className="flex items-center gap-1.5 text-[#9BA99F]">
                    <HardDrive size={13} /> Storage Adapter
                  </dt>
                  <dd className="font-semibold text-[#E8EEE8]">
                    {mlStatus?.storage?.backend || health?.storage || "local"}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#9BA99F]">Alembic Head</dt>
                  <dd className="font-mono font-semibold text-[#C5A66A]">
                    {health?.migration_head || "—"}
                  </dd>
                </div>
              </dl>
              <div className="pt-2 flex gap-4 text-xs">
                <a
                  href={`${API_URL}/docs`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#25A56A] hover:underline"
                >
                  Swagger UI <ExternalLink size={12} />
                </a>
                <a
                  href={`${API_URL}/redoc`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#25A56A] hover:underline"
                >
                  ReDoc <ExternalLink size={12} />
                </a>
              </div>
            </section>

            <section className="ss-card p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#E8EEE8]">
                <Activity size={16} className="text-[#C5A66A]" />
                ML Model Registry Status
              </h3>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-[#29372D]">
                  <dt className="text-[#9BA99F]">Soil Fertility Classifier</dt>
                  <dd className="font-semibold text-[#6BD49E]">
                    {mlStatus?.soil_fertility_classifier?.available
                      ? `Active (${mlStatus.soil_fertility_classifier.algorithm})`
                      : mlStatus?.soil_fertility_classifier?.status || "Checking..."}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#29372D]">
                  <dt className="text-[#9BA99F]">NPK Regression (LUCAS)</dt>
                  <dd className="font-semibold text-[#6BD49E]">
                    {mlStatus?.npk_regression?.available
                      ? `Active (${mlStatus.npk_regression.targets?.join(", ")})`
                      : mlStatus?.npk_regression?.status || "Checking..."}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#29372D]">
                  <dt className="text-[#9BA99F]">Direct NPK Classifier</dt>
                  <dd className="font-medium text-[#E8BA67]">
                    {mlStatus?.status || "Checking..."}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#29372D]">
                  <dt className="text-[#9BA99F]">Soil Texture CNN</dt>
                  <dd className="font-semibold text-[#6BD49E]">
                    {mlStatus?.cnn_soil_classifier?.available
                      ? `Active (${mlStatus.cnn_soil_classifier.backbone || "resnet18"})`
                      : mlStatus?.cnn_soil_classifier?.status || "Checking..."}
                  </dd>
                </div>
                <div className="flex justify-between py-1.5">
                  <dt className="text-[#9BA99F]">Foliar NPK CNN</dt>
                  <dd className="font-semibold text-[#6BD49E]">
                    {mlStatus?.foliar_npk_classifier?.available
                      ? `Active (${mlStatus.foliar_npk_classifier.backbone || "resnet18"})`
                      : mlStatus?.foliar_npk_classifier?.status || "Checking..."}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
