"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
import DashboardLayout from "../components/DashboardLayout";
import { SoilImage, soilImageFileUrl, soilImagesApi } from "../lib/api";

function SoilImageCard({ image }: { image: SoilImage }) {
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
    <article className="overflow-hidden rounded-2xl border border-[#e2e8dd] bg-white">
      {failed ? (
        <div className="flex h-56 items-center justify-center bg-[#edf1ea] px-5 text-center text-sm text-[#879287]">
          Stored image file unavailable
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={soilImageFileUrl(image.image_id, variant)}
          alt={image.original_filename || "Soil image"}
          className="h-56 w-full bg-[#edf1ea] object-cover"
          onError={handleError}
        />
      )}
      <div className="p-4">
        <p className="truncate text-sm font-semibold">{image.original_filename || image.filename}</p>
        <p className="mt-1 text-xs text-[#879287]">Record: {image.soil_id ?? "Not associated"} · {image.processing_status || "Uploaded"}</p>
        <p className="mt-1 text-xs text-[#879287]">{new Date(image.uploaded_at).toLocaleString("en-IN")}</p>
        <a href={soilImageFileUrl(image.image_id, "original")} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs font-semibold text-[#34794a]">
          Open original
        </a>
      </div>
    </article>
  );
}

export default function ImagesPage() {
  const [images, setImages] = useState<SoilImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setImages(await soilImagesApi.list());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load soil images.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    soilImagesApi.list()
      .then((nextImages) => {
        if (active) setImages(nextImages);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load soil images.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const filtered = images.filter((image) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return String(image.image_id).includes(term) ||
      (image.original_filename || image.filename).toLowerCase().includes(term);
  });

  async function deleteImage(image: SoilImage) {
    if (!window.confirm(`Delete image ${image.image_id}? The stored files will also be removed.`)) return;
    try {
      await soilImagesApi.remove(image.image_id);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to delete image.");
    }
  }

  return (
    <DashboardLayout>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#738174]">Media</p>
          <h1 className="mt-1 text-2xl font-bold">Soil image gallery</h1>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-xl border border-[#dfe6da] bg-white p-3 disabled:opacity-50" aria-label="Refresh images"><RefreshCw size={18} /></button>
      </div>
      {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search filename or image ID..."
        className="mb-5 w-full rounded-xl border border-[#dfe6da] bg-white px-4 py-3 text-sm outline-none focus:border-[#4b8a58] sm:max-w-sm"
      />
      {loading ? (
        <p className="py-16 text-center text-sm text-[#879287]">Loading soil images...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#e2e8dd] bg-white py-16 text-center text-sm text-[#879287]">No soil images uploaded.</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((image) => (
            <div key={image.image_id} className="relative">
              <SoilImageCard image={image} />
              <button
                type="button"
                onClick={() => void deleteImage(image)}
                className="absolute right-3 top-3 rounded-lg bg-white/95 p-2 text-red-600 shadow"
                aria-label={`Delete image ${image.image_id}`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
