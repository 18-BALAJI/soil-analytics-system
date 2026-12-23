export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8010";
const API_REQUEST_BASE = typeof window === "undefined" ? API_URL : "";

export interface SoilRecord {
  id: number;
  sample_code: string;
  farm_field?: string | null;
  field_id?: number | null;
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  ph: number;
  organic_matter: number;
  moisture: number;
  created_at: string;
}

export interface SoilField {
  id: number;
  field_code: string;
  farm_name?: string | null;
  field_name: string;
  location?: string | null;
  area_value?: number | null;
  area_unit?: string | null;
  current_crop?: string | null;
  last_sampled_at?: string | null;
  record_count: number;
  created_at: string;
  updated_at: string;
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
  segmentation_status?: string | null;
  has_corrected?: boolean;
  has_segmented?: boolean;
  has_mask?: boolean;
  uploaded_at: string;
}

export interface CnnSoilStatus {
  available: boolean;
  status: string;
  model_version: string | null;
  backbone?: string;
  classes: string[];
  reason?: string | null;
  metrics?: Record<string, unknown> | null;
}

export interface StorageBackendStatus {
  backend: string;
  available: boolean;
  root?: string;
  cloud_bucket?: string | null;
}

export interface CnnPredictionResult {
  image_id: number;
  soil_id: number | null;
  original_filename: string | null;
  available: boolean;
  status: string;
  model_version: string | null;
  backbone?: string;
  prediction?: string;
  confidence?: number;
  probabilities?: Record<string, number>;
}

export interface SoilFertilityStatus {
  available: boolean;
  status: string;
  model_version: string | null;
  algorithm: string;
  classes: string[];
  reason?: string | null;
  test_metrics?: Record<string, unknown> | null;
}

export interface SoilFertilityPrediction {
  available: boolean;
  status: string;
  model_version: string | null;
  algorithm?: string;
  prediction?: string | null;
  confidence?: number | null;
  probabilities?: Record<string, number> | null;
}

export interface SoilFertilityExplanation {
  predicted_class: string;
  predicted_probability: number;
  base_value_log_odds: number;
  shap_values: Record<string, number>;
  normalized_importance: Record<string, number>;
  top_drivers: Array<{ feature: string; shap_value: number }>;
}

export interface MlExplanationResponse {
  available: boolean;
  status: string;
  model_version: string | null;
  method: string;
  shap_version?: string;
  soil_fertility_explanation?: SoilFertilityExplanation | null;
  message: string;
}

export interface NpkThresholdInterpretation {
  status: "Deficient" | "Sufficient" | "Excessive";
  status_source: string;
  unit: string;
  thresholds: { deficient_below: number; sufficient_max: number };
  threshold_basis: string;
  boundary_uncertainty?: boolean;
}

export interface NpkNutrientRegressionResult {
  available: boolean;
  status?: string;
  model_version?: string;
  algorithm?: string;
  diagnostic_method: string;
  predicted_concentration?: number;
  unit: string;
  lab_method: string;
  prediction_interval_80pct?: { lower: number; upper: number } | null;
  uncertainty_level?: string;
  threshold_interpretation?: NpkThresholdInterpretation;
  explanation?: string;
  reason?: string;
  limitations?: string[];
}

export interface NpkRegressionResponse {
  available: boolean;
  status: string;
  model_version?: string | null;
  diagnostic_method: string;
  dataset_source?: string | null;
  ood_detected?: boolean;
  ood_warnings?: string[];
  missing_optional_features?: string[];
  nutrients?: Record<"nitrogen" | "phosphorus" | "potassium", NpkNutrientRegressionResult> | null;
}

export interface MlModelStatus {
  available: boolean;
  status: string;
  model_version: string | null;
  algorithm: string;
  targets: string[];
  classes: string[];
  reason?: string | null;
  trained_at?: string | null;
  dataset_source?: string | null;
  npk_regression?: {
    available: boolean;
    status: string;
    model_version?: string | null;
    algorithm?: string;
    targets?: string[];
    active_nutrients?: Record<string, boolean>;
    dataset_source?: string | null;
    evaluation_metrics?: Record<string, Record<string, unknown>> | null;
    rejected_targets?: Record<string, Record<string, unknown>> | null;
  } | null;
  soil_fertility_classifier?: SoilFertilityStatus;
  cnn_soil_classifier?: CnnSoilStatus;
  foliar_npk_classifier?: CnnSoilStatus;
  storage?: StorageBackendStatus;
}

export interface MlNutrientPrediction {
  classification: "Deficient" | "Sufficient" | "Excessive";
  probabilities: Record<string, number> | null;
}

export interface RuleBasedNpkItem {
  classification: "Deficient" | "Sufficient" | "Excessive";
  measured_value: number;
  unit: string;
  thresholds: { deficient_below: number; sufficient_max: number };
  basis: string;
  note: string;
}

export interface RuleBasedNpkFallback {
  method: string;
  is_ml_prediction: false;
  unit: string;
  source_basis: string;
  disclaimer: string;
  ph_interaction_note?: string | null;
  assessments: {
    nitrogen_status: RuleBasedNpkItem;
    phosphorus_status: RuleBasedNpkItem;
    potassium_status: RuleBasedNpkItem;
  };
}

export interface MlPredictionResponse {
  available: boolean;
  status: string;
  model_version: string | null;
  diagnostic_method?: string;
  regression_available?: boolean;
  npk_regression?: NpkRegressionResponse | null;
  predictions: {
    nitrogen_status: MlNutrientPrediction;
    phosphorus_status: MlNutrientPrediction;
    potassium_status: MlNutrientPrediction;
  } | null;
  rule_based_fallback?: RuleBasedNpkFallback | null;
  soil_fertility_prediction?: SoilFertilityPrediction | null;
  message: string;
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
  parameter_scores?: Record<string, number>;
  limiting_factors?: string[];
  match_explanation?: string;
  regional_seasonal_note?: string;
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
    dap_nitrogen_credit_kg_ha?: number;
    cautions?: string[];
    application_schedule?: Array<{
      stage: string;
      urea_kg_ha: number;
      dap_kg_ha: number;
      mop_kg_ha: number;
      timing: string;
    }>;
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
  variant: "original" | "processed" | "corrected" | "segmented" | "mask" = "original",
) {
  return `/api/soil-images/${imageId}/file?variant=${variant}`;
}

function csrfToken(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const entry = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("soil_csrf="));
  return entry ? decodeURIComponent(entry.slice("soil_csrf=".length)) : undefined;
}

async function fetchApi(path: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  const token = csrfToken();
  if (token) headers.set("X-CSRF-Token", token);
  return fetch(`${API_REQUEST_BASE}${path}`, { ...init, headers, credentials: "include" });
}

async function request<T>(path: string, init?: RequestInit, timeoutMs = 60000): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetchApi(path, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("The request timed out. Please check your connection and try again.");
    }
    throw new Error("Unable to connect right now. Please check your connection and try again.");
  } finally {
    clearTimeout(timeoutId);
  }
  if (response.status === 401 && path !== "/api/auth/refresh" && (path === "/api/auth/me" || !path.startsWith("/api/auth/"))) {
    const refreshed = await fetchApi("/api/auth/refresh", { method: "POST" }).catch(() => null);
    if (refreshed?.ok) return request<T>(path, init, timeoutMs);
  }
  if (!response.ok) {
    let detail = "Request failed. Please try again.";
    try {
      const body = await response.json();
      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body.detail) && body.detail.length > 0) {
        const firstMsg = body.detail[0]?.msg;
        detail = typeof firstMsg === "string" ? firstMsg : "Please check the entered values.";
      } else if (response.status === 503) {
        detail = "Service is temporarily unavailable. Please try again shortly.";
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
  exportCsvUrl: () => "/api/soil-records/export/csv",
  reportPdfUrl: (id: number) => `/api/soil-records/${id}/report.pdf`,
  trends: (farmField?: string) =>
    request<SoilTrendReport>(
      `/api/soil-records/trends${farmField ? `?farm_field=${encodeURIComponent(farmField)}` : ""}`,
    ),
};

export const soilImagesApi = {
  list: () => request<SoilImage[]>("/api/soil-images/"),
  get: (imageId: number) =>
    request<SoilImage>(`/api/soil-images/${imageId}`),
  visualAnalysis: (imageId: number) =>
    request<VisualAnalysisResult>(`/api/soil-images/${imageId}/visual-analysis`),
  explainHeatmapUrl: (imageId: number) =>
    `/api/soil-images/${imageId}/explain-heatmap`,
  cnnPredict: (imageId: number) =>
    request<CnnPredictionResult>(`/api/soil-images/${imageId}/cnn-predict`),
  gradcamUrl: (imageId: number) =>
    `/api/soil-images/${imageId}/gradcam`,
  remove: (imageId: number) =>
    request<void>(`/api/soil-images/${imageId}`, { method: "DELETE" }),
  upload: (file: File, soilId: number, onProgress?: (progress: number) => void) =>
    new Promise<SoilImage>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", file);
      xhr.open("POST", `/api/soil-images/upload?soil_id=${soilId}`);
      const token = csrfToken();
      if (token) xhr.setRequestHeader("X-CSRF-Token", token);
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
  }>("/api/health");
}

export interface AuthUser {
  id: number;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  roles: string[];
  is_email_verified: boolean;
  is_phone_verified: boolean;
}

export interface ManagedUser extends AuthUser {
  is_active: boolean;
  created_at: string;
}

export const authApi = {
  providers: () => request<{ google_enabled: boolean; google_login_url: string }>("/api/auth/providers"),
  register: (payload: { full_name: string; email: string; password: string; terms_accepted: boolean }) =>
    request<{ message: string }>("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
  login: (identifier: string, password: string, remember_me: boolean) =>
    request<{ verification_required?: boolean; purpose?: "register" | "login"; user?: AuthUser; message: string }>("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, password, remember_me }) }),
  sendOtp: (identifier: string, purpose: "register" | "login" | "password_reset") =>
    request<{ message: string }>("/api/auth/send-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, purpose }) }),
  verifyOtp: (identifier: string, code: string, purpose: "register" | "login") =>
    request<{ user: AuthUser; message: string }>("/api/auth/verify-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, code, purpose }) }),
  forgotPassword: (identifier: string) =>
    request<{ message: string }>("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier }) }),
  resetPassword: (identifier: string, code: string, new_password: string) =>
    request<{ message: string }>("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier, code, new_password }) }),
  me: () => request<AuthUser>("/api/auth/me"),
  logout: () => request<{ message: string }>("/api/auth/logout", { method: "POST" }),
};

export interface SoilTrendMetric {
  latest: number;
  slope_per_sample: number;
  projected_next: number;
  direction: "increasing" | "declining" | "stable";
}

export interface SoilTrendReport {
  farm_field: string | null;
  sample_count: number;
  degradation_risk_index: number | null;
  risk_level: string;
  trends: Record<string, SoilTrendMetric>;
  series: Array<{
    id: number;
    sample_code: string;
    farm_field: string | null;
    created_at: string | null;
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    ph: number;
    organic_matter: number;
    moisture: number;
  }>;
  recommendations: string[];
}

export interface SpeakResponse {
  provider: "sarvam_ai" | "browser_tts_fallback";
  sarvam_configured: boolean;
  language: string;
  language_code: string;
  voice_lang_candidates?: string[];
  text: string;
  audio_base64: string | null;
  mime_type: string | null;
  fallback_reason?: string;
}

export const advisoryApi = {
  speak: (payload: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    ph: number;
    organic_matter: number;
    moisture: number;
    language: string;
  }) =>
    request<SpeakResponse>("/api/advisory/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};

export const adminApi = {
  users: () => request<{ users: ManagedUser[] }>("/api/admin/users"),
  setRole: (id: number, role: "ADMIN" | "AGRONOMIST" | "FARMER") =>
    request<AuthUser>(`/api/admin/users/${id}/role`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) }),
  setActive: (id: number, is_active: boolean) =>
    request<{ id: number; is_active: boolean }>(`/api/admin/users/${id}/active`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_active }) }),
};

export interface FullAssessmentResult {
  record: SoilRecord;
  images: SoilImage[];
  fusion_mode: string;
  fusion_method?: string;
  visual_analysis?: VisualAnalysisResult["analysis"] | null;
  ml_npk_prediction?: MlPredictionResponse | null;
  npk_regression?: NpkRegressionResponse | null;
  ml_soil_fertility?: SoilFertilityPrediction | null;
  cnn_soil_classification?: {
    available: boolean;
    status: string;
    model_version?: string | null;
    backbone?: string;
    prediction?: string;
    confidence?: number;
    probabilities?: Record<string, number>;
  } | null;
  foliar_npk_classification?: {
    available: boolean;
    status: string;
    model_version?: string | null;
    backbone?: string;
    prediction?: string;
    confidence?: number;
    probabilities?: Record<string, number>;
    agronomic_guidance?: FoliarGuidance | null;
  } | null;
  cross_modal_notes?: string[];
}

export interface FoliarGuidance {
  visual_symptoms: string;
  likely_nutrient_state: string;
  recommended_action: string;
}

export interface ImageScreenResult {
  mode: string;
  target?: "soil" | "foliar";
  original_filename: string;
  width: number;
  height: number;
  preprocessing: {
    segmentation_status: string;
    foreground_ratio?: number;
  };
  visual_analysis: VisualAnalysisResult["analysis"];
  cnn_soil_classification: {
    available: boolean;
    status: string;
    model_version?: string | null;
    backbone?: string;
    prediction?: string;
    confidence?: number;
    probabilities?: Record<string, number>;
  } | null;
  foliar_npk_classification?: {
    available: boolean;
    status: string;
    model_version?: string | null;
    backbone?: string;
    prediction?: string;
    confidence?: number;
    probabilities?: Record<string, number>;
    agronomic_guidance?: FoliarGuidance | null;
  } | null;
  previews: {
    corrected_data_url: string | null;
    segmented_data_url: string | null;
    gradcam_data_url: string | null;
  };
  scientific_note: string;
}

export const assessmentsApi = {
  get: (recordId: number) => request<FullAssessmentResult>(`/api/assessments/${recordId}`),
  screenImage: (file: File, target: "soil" | "foliar" = "soil") => {
    const form = new FormData();
    form.append("file", file);
    form.append("target", target);
    return request<ImageScreenResult>(
      "/api/assessments/image-screen",
      {
        method: "POST",
        body: form,
      },
      65000,
    );
  },
};

export const mlApi = {
  status: () => request<MlModelStatus>("/api/ml/status"),
  predictNutrientDeficiency: (payload: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    ph: number;
    organic_matter: number;
    moisture: number;
  }) =>
    request<MlPredictionResponse>("/api/ml/nutrient-deficiency/predict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  explain: (payload: {
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    ph: number;
    organic_matter: number;
    moisture: number;
  }) =>
    request<MlExplanationResponse>("/api/ml/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};

export const fieldsApi = {
  list: (search?: string) =>
    request<SoilField[]>(
      search ? `/api/fields/?search=${encodeURIComponent(search)}` : "/api/fields/",
    ),
  create: (payload: {
    field_code: string;
    field_name: string;
    farm_name?: string;
    location?: string;
    area_value?: number;
    area_unit?: string;
    current_crop?: string;
  }) =>
    request<SoilField>("/api/fields/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  update: (
    fieldId: number,
    payload: Partial<{
      farm_name: string;
      field_name: string;
      location: string;
      area_value: number;
      area_unit: string;
      current_crop: string;
    }>,
  ) =>
    request<SoilField>(`/api/fields/${fieldId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  remove: (fieldId: number) =>
    request<void>(`/api/fields/${fieldId}`, { method: "DELETE" }),
};
