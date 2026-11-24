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
  average_organic_matter: number | null;
  average_moisture: number | null;
  recent: SoilRecord[];
}

export interface CropRecommendation {
  id: string;
  name: string;
  category: string;
  season: string;
  suitability_score: number;
  recommendation_category: "Highly Recommended" | "Suitable with Amendments" | "Not Recommended";
  description: string;
  fertilizer_plan: string;
}

export interface ParameterEvaluation {
  value: number;
  status: string;
  level: "optimal" | "warning" | "critical";
  score: number;
  advice: string;
}

export interface SoilAdvisory {
  overall_shi: number;
  rating: string;
  rating_color: "emerald" | "teal" | "amber" | "rose";
  parameters: {
    ph: ParameterEvaluation;
    nitrogen: ParameterEvaluation;
    phosphorus: ParameterEvaluation;
    potassium: ParameterEvaluation;
    organic_matter: ParameterEvaluation;
    moisture: ParameterEvaluation;
  };
  crops: CropRecommendation[];
  fertilizer_recommendations: {
    nitrogen_deficit_mg_kg: number;
    phosphorus_deficit_mg_kg: number;
    potassium_deficit_mg_kg: number;
    recommended_urea_kg_ha: number;
    recommended_dap_kg_ha: number;
    recommended_mop_kg_ha: number;
  };
}

export interface VisualAnalysisResult {
  image_id: number;
  soil_id: number | null;
  original_filename: string | null;
  analysis: {
    width: number;
    height: number;
    dominant_color_hex: string;
    mean_rgb: { r: number; g: number; b: number };
    hsv: {
      hue_degrees: number;
      saturation_pct: number;
      value_brightness_pct: number;
    };
    soil_tone: {
      darkness_index: number;
      organic_matter_visual_indicator: string;
      redness_index: number;
    };
    texture: {
      estimated_class: string;
      description: string;
      edge_density_pct: number;
      sharpness_score: number;
      illumination: string;
    };
  };
}

export function soilImageFileUrl(
  imageId: number,
  variant: "original" | "processed" = "original",
) {
  return `${API_URL}/api/soil-images/${imageId}/file?variant=${variant}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("The request timed out. Please verify that the backend server is running.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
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
  list: (search?: string) =>
    request<SoilRecord[]>(`/api/soil-records/${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  summary: () => request<SoilSummary>("/api/soil-records/summary"),
  get: (id: number) => request<SoilRecord>(`/api/soil-records/${id}`),
  advisory: (id: number) => request<SoilAdvisory & { sample_code: string; farm_field?: string }>(`/api/soil-records/${id}/advisory`),
  evaluate: (record: Omit<SoilRecord, "id" | "created_at">) =>
    request<SoilAdvisory & { sample_code: string; farm_field?: string }>("/api/soil-records/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }),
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
  exportCsvUrl: () => `${API_URL}/api/soil-records/export/csv`,
};

export const soilImagesApi = {
  list: () => request<SoilImage[]>("/api/soil-images/"),
  get: (imageId: number) =>
    request<SoilImage>(`/api/soil-images/${imageId}`),
  visualAnalysis: (imageId: number) =>
    request<VisualAnalysisResult>(`/api/soil-images/${imageId}/visual-analysis`),
  remove: (imageId: number) =>
    request<void>(`/api/soil-images/${imageId}`, { method: "DELETE" }),
  upload: (file: File, soilId: number, onProgress?: (progress: number) => void) =>
    new Promise<SoilImage>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", file);
      xhr.open("POST", `${API_URL}/api/soil-images/upload?soil_id=${soilId}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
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
  return request<{
    status: string;
    database: string;
    storage?: string;
    version?: string;
    migration_head?: string | null;
  }>("/health");
}
