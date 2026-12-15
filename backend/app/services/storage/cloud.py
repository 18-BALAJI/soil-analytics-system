"""Cloud-ready Object Storage Adapter (Local / AWS S3 / Google Cloud Storage).

Provides a unified storage abstraction alongside local.py so the platform can
run purely locally (default) or sync uploaded/processed soil imagery to AWS S3
or GCS when cloud credentials and boto3/google-cloud-storage are configured.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from backend.app.core.config import settings
from backend.app.services.storage.local import data_root, path_to_storage_key, resolve_storage_path

logger = logging.getLogger(__name__)


def get_storage_status() -> dict[str, Any]:
    """Report active storage backend and cloud configuration readiness."""
    backend = (getattr(settings, "STORAGE_BACKEND", "local") or "local").strip().lower()
    bucket = (getattr(settings, "CLOUD_STORAGE_BUCKET", "") or "").strip()

    if backend == "local":
        root = data_root()
        return {
            "backend": "local",
            "available": root.is_dir(),
            "root": str(root),
            "cloud_bucket": None,
        }

    if backend == "s3":
        try:
            import boto3  # type: ignore  # noqa: F401
            sdk_installed = True
        except ImportError:
            sdk_installed = False
        return {
            "backend": "s3",
            "available": bool(bucket) and sdk_installed,
            "cloud_bucket": bucket or None,
            "sdk_installed": sdk_installed,
        }

    if backend == "gcs":
        try:
            from google.cloud import storage as _gcs  # type: ignore  # noqa: F401
            sdk_installed = True
        except ImportError:
            sdk_installed = False
        return {
            "backend": "gcs",
            "available": bool(bucket) and sdk_installed,
            "cloud_bucket": bucket or None,
            "sdk_installed": sdk_installed,
        }

    return {"backend": backend, "available": False, "cloud_bucket": bucket or None}


def mirror_to_cloud_if_configured(local_path: Path, storage_key: str | None = None) -> dict[str, Any]:
    """Upload a local processed/original artifact to S3/GCS when configured.

    Always leaves the local file intact and never fails local uploads if cloud
    credentials are absent; returns upload metadata for observability.
    """
    backend = (getattr(settings, "STORAGE_BACKEND", "local") or "local").strip().lower()
    bucket = (getattr(settings, "CLOUD_STORAGE_BUCKET", "") or "").strip()
    key = storage_key or path_to_storage_key(local_path)

    if backend == "local" or not bucket:
        return {"mirrored": False, "backend": "local", "key": key}

    if backend == "s3":
        try:
            import boto3  # type: ignore

            client = boto3.client("s3")
            client.upload_file(str(local_path), bucket, key)
            return {"mirrored": True, "backend": "s3", "bucket": bucket, "key": key}
        except Exception as exc:
            logger.warning("S3 mirror skipped (%s): %s", key, type(exc).__name__)
            return {"mirrored": False, "backend": "s3", "error": type(exc).__name__}

    if backend == "gcs":
        try:
            from google.cloud import storage as gcs  # type: ignore

            client = gcs.Client()
            blob = client.bucket(bucket).blob(key)
            blob.upload_from_filename(str(local_path))
            return {"mirrored": True, "backend": "gcs", "bucket": bucket, "key": key}
        except Exception as exc:
            logger.warning("GCS mirror skipped (%s): %s", key, type(exc).__name__)
            return {"mirrored": False, "backend": "gcs", "error": type(exc).__name__}

    return {"mirrored": False, "backend": backend, "key": key}


def retrieve_from_cloud_if_configured(storage_key: str, local_dest: Path | None = None) -> Path | None:
    """Download an object from S3/GCS to local disk cache when configured and missing locally."""
    dest = local_dest or resolve_storage_path(storage_key)
    if dest is None:
        return None
    if dest.is_file():
        return dest

    backend = (getattr(settings, "STORAGE_BACKEND", "local") or "local").strip().lower()
    bucket = (getattr(settings, "CLOUD_STORAGE_BUCKET", "") or "").strip()
    if backend == "local" or not bucket:
        return None

    dest.parent.mkdir(parents=True, exist_ok=True)
    if backend == "s3":
        try:
            import boto3  # type: ignore

            boto3.client("s3").download_file(bucket, storage_key, str(dest))
            return dest if dest.is_file() else None
        except Exception as exc:
            logger.warning("S3 download failed (%s): %s", storage_key, type(exc).__name__)
            return None

    if backend == "gcs":
        try:
            from google.cloud import storage as gcs  # type: ignore

            blob = gcs.Client().bucket(bucket).blob(storage_key)
            blob.download_to_filename(str(dest))
            return dest if dest.is_file() else None
        except Exception as exc:
            logger.warning("GCS download failed (%s): %s", storage_key, type(exc).__name__)
            return None

    return None


def delete_from_cloud_if_configured(storage_key: str | None) -> dict[str, Any]:
    """Delete an object from S3/GCS when cloud storage is enabled."""
    if not storage_key:
        return {"deleted": False, "backend": "none"}
    backend = (getattr(settings, "STORAGE_BACKEND", "local") or "local").strip().lower()
    bucket = (getattr(settings, "CLOUD_STORAGE_BUCKET", "") or "").strip()
    if backend == "local" or not bucket:
        return {"deleted": False, "backend": "local", "key": storage_key}

    if backend == "s3":
        try:
            import boto3  # type: ignore

            boto3.client("s3").delete_object(Bucket=bucket, Key=storage_key)
            return {"deleted": True, "backend": "s3", "bucket": bucket, "key": storage_key}
        except Exception as exc:
            logger.warning("S3 delete skipped (%s): %s", storage_key, type(exc).__name__)
            return {"deleted": False, "backend": "s3", "error": type(exc).__name__}

    if backend == "gcs":
        try:
            from google.cloud import storage as gcs  # type: ignore

            blob = gcs.Client().bucket(bucket).blob(storage_key)
            blob.delete()
            return {"deleted": True, "backend": "gcs", "bucket": bucket, "key": storage_key}
        except Exception as exc:
            logger.warning("GCS delete skipped (%s): %s", storage_key, type(exc).__name__)
            return {"deleted": False, "backend": "gcs", "error": type(exc).__name__}

    return {"deleted": False, "backend": backend, "key": storage_key}


__all__ = [
    "delete_from_cloud_if_configured",
    "get_storage_status",
    "mirror_to_cloud_if_configured",
    "resolve_storage_path",
    "retrieve_from_cloud_if_configured",
]
