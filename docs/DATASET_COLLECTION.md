# Dataset Collection

## Status

No external soil image dataset has been downloaded or curated. This document and manifest are pending collection and labeling.

## Proposed directories

- `data/raw/soil_images/`
- `data/processed/images/`
- `data/labels/`
- `data/external/`

## Potential sources

| Source | Official URL | Description | Image formats | Labels | Licensing / usage |
|---|---|---|---|---|---|
| ICAR | https://icar.gov.in | Indian agricultural research and institutional resources | Varies; verify before use | Varies | Research-use and redistribution terms must be verified per repository |
| USDA | https://www.usda.gov | U.S. agricultural agencies and linked public research resources | Varies | Varies | Check agency and dataset-specific public-use terms |
| Public agricultural research repositories | Example: Zenodo or university repositories | Published agricultural studies may include soil imagery | Usually JPEG/PNG/TIFF | Study-specific | Confirm the repository record license and DOI conditions |
| Open-source soil image datasets | Example: Kaggle or Hugging Face when explicitly licensed | Community soil and land datasets | Usually JPEG/PNG | Dataset-specific | Verify license; do not download restricted or unclear data |

All sources must be verified before use. Download instructions: obtain a DOI or official download URL, review the license, record provenance in `data/labels/dataset_manifest.json`, and scan the archive before extraction.
