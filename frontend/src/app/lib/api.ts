export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8010";

export interface SoilRecord {
  id: number;
  sample_code: string;
  farm_field?: string | null;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  organic_matter: number;
  moisture: number;
  created_at: string;
}

export interface SoilImage {
  image_id: number;
  soil_id: number | null;
  original_filename: string | null;
  filename: string;
  image_path: string;
  processed_image_path: string | null;
  width: number | null;
  height: number | null;
  processing_status: string | null;
  uploaded_at: string;
}

export interface SoilSummary {
  total_records: number;
  average_ph: number | null;
  average_nitrogen: number | null;
  average_phosphorus: number | null;
  average_potassium: number | null;
  recent: SoilRecord[];
}

export function soilImageFileUrl(
  imageId: number,
  variant: "original" | "processed" = "original",
) {
  return `${API_URL}/api/soil-images/${imageId}/file?variant=${variant}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("The request timed out. Please verify the backend connection.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
  if (!response.ok) {
    let detail = "Request failed.";
    try {
      const body = await response.json();
      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (response.status === 503 && body.status === "degraded") {
        detail = `System degraded: database ${body.database}, storage ${body.storage}.`;
      } else {
        detail = "Please check the submitted values.";
      }
    } catch {}
    throw new Error(detail);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const soilRecordsApi = {
  list: () => request<SoilRecord[]>("/api/soil-records/"),
  summary: () => request<SoilSummary>("/api/soil-records/summary"),
  get: (id: number) => request<SoilRecord>(`/api/soil-records/${id}`),
  create: (record: Omit<SoilRecord, "id" | "created_at">) =>
    request<SoilRecord>("/api/soil-records/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }),
  update: (id: number, record: Partial<SoilRecord>) =>
    request<SoilRecord>(`/api/soil-records/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }),
  remove: (id: number) =>
    request<void>(`/api/soil-records/${id}`, { method: "DELETE" }),
};

export const soilImagesApi = {
  list: () => request<SoilImage[]>("/api/soil-images/"),
  get: (imageId: number) =>
    request<SoilImage>(`/api/soil-images/${imageId}`),
  remove: (imageId: number) =>
    request<void>(`/api/soil-images/${imageId}`, { method: "DELETE" }),
  upload: (file: File, soilId: number, onProgress: (progress: number) => void) =>
    new Promise<SoilImage>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", file);
      xhr.open("POST", `${API_URL}/api/soil-images/upload?soil_id=${soilId}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(JSON.parse(xhr.responseText) as SoilImage);
        } else {
          try {
            reject(new Error(JSON.parse(xhr.responseText).detail || "Image upload failed."));
          } catch {
            reject(new Error("Image upload failed."));
          }
        }
      };
      xhr.onerror = () => reject(new Error("Network error during image upload."));
      xhr.send(form);
    }),
};

export async function getHealth() {
  return request<{ status: string; database: string }>("/health");
}
