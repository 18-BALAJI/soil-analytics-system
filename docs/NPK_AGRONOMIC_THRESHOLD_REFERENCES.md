# NPK Agronomic Threshold References — SoilSense AI

SoilSense AI strictly distinguishes **measured soil chemistry heuristics (`mg/kg`)** from **Path B regression concentration predictions (`g/kg` Total N / `mg/kg` Olsen P / `mg/kg` Exch. K)** evaluated under **Path C independently documented agronomic thresholds**.

---

## 1. Path C Regression Thresholds (LUCAS Laboratory Analytical Methods)

Defined in [`npk_regressor.py`](../backend/app/services/ml/npk_regressor.py) and exported at runtime in `backend/app/ml_artifacts/npk_classifier/threshold_reference.json` and `GET /api/ml/status` (`threshold_reference`):

| Nutrient | Model Output Unit | Analytical Method | Deficient | Sufficient | Excessive | Primary Documented References |
|---|---|---|---|---|---|---|
| **Nitrogen (Total N)** | `g/kg` | ISO 11261 modified Kjeldahl Total Nitrogen | `< 1.0 g/kg` | `1.0 – 2.5 g/kg` | `> 2.5 g/kg` | Tóth et al. (2013), *LUCAS Topsoil Survey: Methodology, Data and Results*, JRC Technical Report `EUR 26102 EN` |
| **Phosphorus (Olsen P)** | `mg/kg` | ISO 11263 $0.5\text{ M }\text{NaHCO}_3$ Olsen extraction | `< 10.0 mg/kg` | `10.0 – 30.0 mg/kg` | `> 30.0 mg/kg` | Tóth et al. (2014), *Evaluated European cropland Olsen P availability*; AHDB RB209 UK DEFRA P Index (`< 9–10` Index 0, `15–25` target, `> 30` Index 3+/excess runoff risk) |
| **Potassium (Exch. K)** | `mg/kg` | Extractable Potassium (ammonium acetate equivalent) | `< 100.0 mg/kg` | `100.0 – 250.0 mg/kg` | `> 250.0 mg/kg` | Tóth et al. (2014) LUCAS K baseline; AHDB RB209 / FAO exchangeable K guidelines (mineralogy & CEC dependent) |

---

## 2. Method-Specific Equivalence & Conversion Boundaries

1. **Total Nitrogen (`g/kg`, ISO 11261) vs. Indian Soil Health Card Mineralizable N (`mg/kg`, Alkaline $\text{KMnO}_4$):**
   - **NEVER convert 1:1.** `1 g/kg` Total Nitrogen (`1,000 mg/kg` total N) is bound mostly in organic humus, whereas Indian Soil Health Card testing (`mg/kg` or `kg/ha`) measures the active mineralizable fraction (~`2–5%` of total N). Therefore SoilSense keeps LUCAS N predictions explicitly labeled in **`g/kg` (ISO 11261 Total Nitrogen)**.
2. **Olsen Phosphorus (`mg/kg`, ISO 11263) vs. Bray-1 / Mehlich-3 Phosphorus:**
   - Olsen P is calibrated for neutral-to-alkaline / calcareous soils ($\text{NaHCO}_3$ pH 8.5), while Bray-1 / Mehlich-3 target acidic-to-neutral North American soils (`Zenodo 4969628`). SoilSense does not merge Bray-1 / Mehlich-3 concentrations into the LUCAS Olsen model.
3. **Rule-Based Lab Input Heuristics (`engine.py` & `rule_based_npk_fallback`, Indian `mg/kg` scale):**
   - When the farmer provides measured SHC lab values directly: Nitrogen `< 110 / 110–220 / > 220 mg/kg`, Phosphorus `< 20 / 20–120 / > 120 mg/kg`, Potassium `< 50 / 50–280 / > 280 mg/kg`.

---

## 3. Regional & Soil-Specific Caveats
- LUCAS threshold interpretations are calibrated on European temperate, Mediterranean, and boreal/alpine topsoils (`0–20 cm`).
- Tropical Oxisols/Ultisols (low-activity clays, high Fe/Al P-fixation) and Vertisols (high smectitic K retention) may require altered crop-specific sufficiency targets via regional ICAR / KVK Soil Testing Laboratories.
