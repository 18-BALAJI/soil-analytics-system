# Week 1-2 Implementation Report

## Project objective

Deliver a demonstrable soil laboratory data ingestion and soil image preprocessing pipeline for SoilSense AI.

## Requirements completed

### Fully implemented
- FastAPI soil record CRUD remains available.
- PostgreSQL-backed soil record creation and retrieval.
- Backward-compatible `farm_field` and soil image metadata migrations.
- JPEG/PNG server validation using Pillow actual content verification.
- Configurable upload size validation.
- Unique safe upload filenames.
- Original image storage under `data/uploads/`.
- 224 x 224 padded processed PNG storage under `data/processed/images/`.
- Mild white-balance normalization and training augmentation helpers.
- Soil image metadata persistence and image list/detail endpoints.
- Frontend live soil record refresh and real record/image counts.
- Responsive Next.js form, file selection, drag-and-drop, camera fallback, live MediaDevices preview, capture, progress, success and error states.
- Dataset manifest template and collection documentation.
- Unit tests for JPEG validation, preprocessing, corrupt images, and augmentation determinism.

### Partially implemented
- Automatic background removal is not applied; processed images preserve the original evidence and report `segmented_status=preserved_original`.
- External datasets are pending because no verified download was collected.

### Pending
- Curated labeled soil image datasets.
- ML model training and prediction.

## Architecture

- Frontend: Next.js, React, TypeScript.
- API: FastAPI.
- Database: PostgreSQL through SQLAlchemy and Alembic.
- Imaging: Pillow, OpenCV, NumPy.

## Image ingestion workflow

1. Browser validates file type and size.
2. FastAPI validates MIME type and reads the upload.
3. Pillow verifies actual JPEG/PNG content and dimensions.
4. Original bytes are saved with a UUID filename.
5. Pillow/OpenCV create a 224 x 224 padded processed PNG.
6. SQLAlchemy persists metadata in `soil_images`.
7. The API returns only after processing and persistence succeed.

## PostgreSQL verification

- Alembic migrations successfully applied through revision `9d3f2b6c1458`.
- A real soil record was created through the API: sample `TEST-e970431c`, farm field `Demo Field`.
- JPEG upload API returned HTTP 201 with image ID 6, associated soil record ID 2, processed status, dimensions, original path and processed path.

## API endpoints

- `POST /api/soil-records/`
- `GET /api/soil-records/`
- `GET /api/soil-records/{record_id}`
- `PATCH /api/soil-records/{record_id}`
- `DELETE /api/soil-records/{record_id}`
- `POST /api/soil-images/upload`
- `GET /api/soil-images/`
- `GET /api/soil-images/{image_id}`

Swagger UI is available at `/docs`.

## Testing results

- Backend image processing unit tests: 3 passed.
- Frontend production build: passed.
- FastAPI health endpoint: passed.
- OpenAPI route registration: passed.
- PostgreSQL record creation: passed.
- JPEG upload, processing and metadata persistence: passed.
- Corrupted and oversized rejection logic: implemented and covered at the service level.

## Demonstration instructions

1. Start FastAPI on `127.0.0.1:8000`.
2. Start Next.js with `npm run dev`.
3. Open `http://localhost:3000`.
4. Enter the sample ID, farm/field and laboratory measurements.
5. Select or capture a JPG/PNG, or use drag-and-drop.
6. Save the assessment.
7. Open `/docs` to test endpoints.
8. Refresh the dashboard to confirm live record and image totals.

## Limitations

- Browser camera access requires HTTPS or localhost and user permission.
- Live grabcut/background removal is intentionally not applied to avoid altering soil evidence inaccurately.
- No production ML inference or crop prediction is claimed.

## Future work

- Validate and label curated datasets.
- Train and version soil nutrient and classification models.
- Add soil-record-specific analysis history.
- Add authenticated farm/user accounts.
