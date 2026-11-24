"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Trash2, Eye, Pencil } from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import { SoilRecord, soilRecordsApi } from "../lib/api";

export default function RecordsPage() {
  const [records, setRecords] = useState<SoilRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<SoilRecord | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRecords(await soilRecordsApi.list());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load soil records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    soilRecordsApi.list()
      .then((nextRecords) => {
        if (active) setRecords(nextRecords);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load soil records.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return records;
    return records.filter((record) =>
      record.sample_code.toLowerCase().includes(term) ||
      (record.farm_field || "").toLowerCase().includes(term)
    );
  }, [records, search]);

  async function removeRecord(record: SoilRecord) {
    if (!window.confirm(`Delete soil record ${record.sample_code}?`)) return;
    try {
      await soilRecordsApi.remove(record.id);
      setSelected(null);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to delete the soil record.");
    }
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    try {
      const updated = await soilRecordsApi.update(selected.id, {
        farm_field: String(form.get("farm_field") || "") || null,
        nitrogen: Number(form.get("nitrogen")),
        phosphorus: Number(form.get("phosphorus")),
        potassium: Number(form.get("potassium")),
        ph: Number(form.get("ph")),
        organic_matter: Number(form.get("organic_matter")),
        moisture: Number(form.get("moisture")),
      });
      setSelected(updated);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update the soil record.");
    }
  }

  return (
    <DashboardLayout>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#738174]">History</p>
          <h1 className="mt-1 text-2xl font-bold">Soil records</h1>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="flex items-center justify-center gap-2 rounded-xl border border-[#dfe6da] bg-white px-4 py-3 text-sm font-semibold disabled:opacity-50">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      <section className="rounded-2xl border border-[#e2e8dd] bg-white p-4 md:p-6">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sample ID or farm / field..." className="w-full rounded-xl border border-[#dfe6da] px-4 py-3 text-sm outline-none focus:border-[#4b8a58] sm:max-w-sm" />

        {loading ? (
          <p className="py-12 text-center text-sm text-[#879287]">Loading soil records...</p>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#879287]">{search ? "No records match your search." : "No soil records have been saved."}</div>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead><tr className="border-b text-xs text-[#879287]"><th className="pb-3">Sample ID</th><th className="pb-3">Farm / Field</th><th className="pb-3">N</th><th className="pb-3">P</th><th className="pb-3">K</th><th className="pb-3">pH</th><th className="pb-3">Organic matter</th><th className="pb-3">Moisture</th><th className="pb-3">Date</th><th className="pb-3 text-right">Actions</th></tr></thead>
              <tbody>{filtered.map((record) => (
                <tr key={record.id} className="border-b last:border-0">
                  <td className="py-4 font-semibold">{record.sample_code}</td>
                  <td className="py-4">{record.farm_field || "—"}</td>
                  <td className="py-4">{record.nitrogen}</td><td className="py-4">{record.phosphorus}</td><td className="py-4">{record.potassium}</td><td className="py-4">{record.ph}</td><td className="py-4">{record.organic_matter}%</td><td className="py-4">{record.moisture}%</td>
                  <td className="py-4 text-[#718071]">{new Date(record.created_at).toLocaleDateString("en-IN")}</td>
                  <td className="py-4">
                    <div className="flex justify-end gap-1">
                      <button type="button" onClick={() => setSelected(record)} className="rounded-lg p-2 text-[#718071] hover:bg-[#f1f5ee]" aria-label={`View ${record.sample_code}`}><Eye size={16} /></button>
                      <button type="button" onClick={() => removeRecord(record)} className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label={`Delete ${record.sample_code}`}><Trash2 size={16} /></button>
                    </div>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <section className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 md:p-6">
            <div className="flex items-center justify-between"><h2 className="font-bold">Record {selected.sample_code}</h2><button type="button" onClick={() => setSelected(null)} className="rounded-lg px-3 py-2 text-sm">Close</button></div>
            <form onSubmit={saveEdit} className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                ["farm_field", "Farm / Field", selected.farm_field || ""],
                ["nitrogen", "Nitrogen (mg/kg)", selected.nitrogen],
                ["phosphorus", "Phosphorus (mg/kg)", selected.phosphorus],
                ["potassium", "Potassium (mg/kg)", selected.potassium],
                ["ph", "Soil pH", selected.ph],
                ["organic_matter", "Organic matter (%)", selected.organic_matter],
                ["moisture", "Moisture (%)", selected.moisture],
              ].map(([name, label, value]) => (
                <label key={String(name)} className="text-sm font-medium">{label}<input name={String(name)} defaultValue={String(value)} type={name === "farm_field" ? "text" : "number"} step="any" className="mt-2 w-full rounded-xl border border-[#dfe6da] px-3 py-3" /></label>
              ))}
              <button type="submit" className="flex items-center justify-center gap-2 rounded-xl bg-[#34794a] px-4 py-3 text-sm font-semibold text-white sm:col-span-2"><Pencil size={16} /> Save changes</button>
            </form>
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
