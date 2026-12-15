# NPK Data Preprocessing Pipeline — LUCAS Topsoil Survey

**Pipeline Script:** [`scripts/curate_npk_lucas.py`](../scripts/curate_npk_lucas.py)  
**Source Archive:** `Zenodo 22845926` (`lucas_dataset.csv`, `CC-BY-4.0`, `31,996,068` bytes)  
**Verified Checksums:** `MD5 = 9e9661be9a5a4100e0455ad104c855d3`, `SHA-256 = a2eebf5ab1216fc989cc65a94fae373fc98188495a77313c093b9916361a7250`  
**Curated Manifest:** [`data/labels/lucas_npk_manifest.json`](../data/labels/lucas_npk_manifest.json)

---

## 1. Schema Verification & Unit Standardization
- Required source columns validated strictly before processing: `POINT_ID`, `Year`, `pH_H2O`, `OC`, `awc`, `clay`, `silt`, `sand`, `coarse`, `bulk_density`, `CaCO3`, `Elevation`, `TMeanY`, `PTotY`, `Latitude`, `Longitude`, `N`, `P`, `K`.
- **Organic Carbon to Organic Matter Conversion (Van Bemmelen):**
  $$\text{organic\_carbon\_pct} = \frac{\text{OC (g/kg)}}{10.0}, \qquad \text{organic\_matter (\%)} = \text{organic\_carbon\_pct} \times 1.724$$
- **Target Units Preserved Without Distortion:**
  - `nitrogen_g_kg`: ISO 11261 modified Kjeldahl Total Nitrogen in **`g/kg`** (`0.01–40.0`). Not falsely relabeled as mineralizable available N (`mg/kg`).
  - `phosphorus_mg_kg`: ISO 11263 Olsen bicarbonate-extractable P in **`mg/kg`** (`0.0–1000.0`).
  - `potassium_mg_kg`: Extractable K in **`mg/kg`** (`0.0–5000.0`).

---

## 2. Cleaning, Deduplication & Validity Filtering
| Step | Outcome |
|---|---:|
| Raw CSV Rows | `60,631` |
| `(point_id, year)` Duplicate Removal | `0` duplicate pairs found |
| Core Invalid Removal (`ph` missing or `<2.0` or `>11.0`; `organic_matter` missing or `<0` or `>100`) | `5` rows removed |
| Valid Curated Rows Retained | **`60,626`** |
| Unique Geographic Sampling Points (`point_id`) | **`27,299`** (`2009`: 19,788; `2015`: 21,858; `2018`: 18,980) |

Out-of-bounds optional covariates (`awc` `[0,1]`, `clay/silt/sand/coarse` `[0,100]`, `bulk_density` `[0.05,2.65]`, `caco3` `[0,1000]`) were coerced to `NaN` rather than dropping valid target observations. Feature quantile ranges (`p01`, `p05`, `median`, `p95`, `p99`) were computed **strictly on the training partition** and saved to `feature_schema.json` for OOD monitoring.

---

## 3. Spatial Group Splitting & Leakage Prevention
- **Target Leakage Guard:** Neither `nitrogen_g_kg`, `phosphorus_mg_kg`, `potassium_mg_kg`, nor any NPK proxy is permitted in `REGRESSION_FEATURES` (`ph`, `organic_matter`, `awc`, `clay`, `silt`, `sand`, `coarse`, `bulk_density`, `caco3`, `elevation`, `tmean_y`, `ptot_y`).
- **Spatial Holdout (`GroupShuffleSplit(test_size=0.2, random_state=42)`):** Split strictly by `point_id`:
  - `train`: **`48,548`** rows (`nitrogen`: 48,529, `phosphorus`: 48,204, `potassium`: 48,536)
  - `test`: **`12,078`** rows (`nitrogen`: 12,076, `phosphorus`: 12,003, `potassium`: 12,078)
  - **`spatial_point_overlap_count = 0`** verified programmatically before exporting.
