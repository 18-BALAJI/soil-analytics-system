"use client";

import { useCallback, useEffect, useState } from "react";
import { Shield, ShieldCheck, UserRoundCog, Users } from "lucide-react";
import DashboardLayout from "../../components/DashboardLayout";
import { adminApi, authApi, AuthUser, ManagedUser } from "../../lib/api";
import { useI18n } from "../../lib/i18n";

const roles = ["FARMER", "AGRONOMIST", "ADMIN"] as const;

export default function AdminUsersPage() {
  const { tx } = useI18n();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [actor, setActor] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [result, current] = await Promise.all([adminApi.users(), authApi.me()]);
      setUsers(result.users); setActor(current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load users.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  async function changeRole(user: ManagedUser, role: typeof roles[number]) {
    setSaving(user.id); setError(""); setNotice("");
    try {
      await adminApi.setRole(user.id, role);
      setNotice(`Role updated for ${user.full_name}.`);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update role."); }
    finally { setSaving(null); }
  }

  async function toggleActive(user: ManagedUser) {
    setSaving(user.id); setError(""); setNotice("");
    try {
      await adminApi.setActive(user.id, !user.is_active);
      setNotice(`${user.full_name} is now ${user.is_active ? "deactivated" : "active"}.`);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update account state."); }
    finally { setSaving(null); }
  }

  return <DashboardLayout>
    <div className="mb-7 flex items-start gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-900"><UserRoundCog size={21} /></span>
      <div><h2 className="text-xl font-semibold tracking-tight text-slate-900">{tx("Workspace accounts")}</h2><p className="mt-1 text-sm text-slate-500">Review verified accounts and assign their application role.</p></div>
    </div>
    <div className="mb-5 grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="flex items-center gap-2 text-xs font-medium text-slate-500"><Users size={15} /> {tx("Accounts")}</p><p className="mt-2 text-2xl font-semibold text-slate-900">{users.length}</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="flex items-center gap-2 text-xs font-medium text-slate-500"><ShieldCheck size={15} /> {tx("Administrators")}</p><p className="mt-2 text-2xl font-semibold text-slate-900">{users.filter((user) => user.roles.includes("ADMIN")).length}</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="flex items-center gap-2 text-xs font-medium text-slate-500"><Shield size={15} /> {tx("Active accounts")}</p><p className="mt-2 text-2xl font-semibold text-slate-900">{users.filter((user) => user.is_active).length}</p></div>
    </div>
    {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{notice}</p>}
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4"><h3 className="text-sm font-semibold text-slate-900">{tx("Users and permissions")}</h3><p className="mt-1 text-xs text-slate-500">{tx("Account status, roles, and access control")}</p></div>
      {loading ? <div className="p-8 text-center text-sm text-slate-500">{tx("Loading account...")}</div> : users.length === 0 ? <div className="p-8 text-center text-sm text-slate-500">No user accounts were found.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-slate-50 text-xs font-medium text-slate-500"><tr><th className="px-5 py-3">{tx("Name")}</th><th className="px-4 py-3">{tx("Status")}</th><th className="px-4 py-3">{tx("Role")}</th><th className="px-4 py-3">{tx("Status")}</th><th className="px-5 py-3 text-right">{tx("Actions")}</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{users.map((user) => {
          const verified = user.is_email_verified || user.is_phone_verified;
          const own = actor?.id === user.id;
          return <tr key={user.id}>
            <td className="px-5 py-3.5"><p className="font-medium text-slate-900">{user.full_name}{own && <span className="ml-2 text-[10px] font-medium text-slate-400">YOU</span>}</p><p className="mt-0.5 text-xs text-slate-500">{user.email || user.phone_number}</p></td>
            <td className="px-4 py-3.5"><span className={`rounded-full px-2 py-1 text-[11px] font-medium ${verified ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>{verified ? tx("Verified") : tx("Pending")}</span></td>
            <td className="px-4 py-3.5"><label className="sr-only" htmlFor={`role-${user.id}`}>Role for {user.full_name}</label><select id={`role-${user.id}`} value={user.roles[0] || "FARMER"} disabled={own || saving === user.id} onChange={(event) => void changeRole(user, event.target.value as typeof roles[number])} className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 disabled:bg-slate-50 disabled:text-slate-400">{roles.map((role) => <option key={role}>{role}</option>)}</select></td>
            <td className="px-4 py-3.5"><span className={`inline-flex items-center gap-1.5 text-xs ${user.is_active ? "text-emerald-800" : "text-slate-500"}`}><span className={`h-1.5 w-1.5 rounded-full ${user.is_active ? "bg-emerald-600" : "bg-slate-400"}`} />{user.is_active ? tx("Active") : tx("Inactive")}</span></td>
            <td className="px-5 py-3.5 text-right"><button type="button" disabled={own || saving === user.id} onClick={() => void toggleActive(user)} className="rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">{saving === user.id ? tx("Checking...") : user.is_active ? tx("Deactivate") : tx("Activate")}</button></td>
          </tr>;
        })}</tbody>
      </table></div>}
    </div>
  </DashboardLayout>;
}
