from backend.app.services.storage import path_to_storage_key, resolve_storage_path
from backend.app.services.storage.local import data_root


def test_storage_key_is_relative_to_data_root():
    sample = data_root() / "uploads" / "unit-test-storage.jpg"
    assert path_to_storage_key(sample).startswith("uploads/")


def test_path_traversal_is_rejected():
    assert resolve_storage_path("../../outside.txt") is None


def test_legacy_absolute_path_is_resolved_inside_data_root():
    legacy = data_root() / "uploads" / "legacy-test.jpg"
    assert resolve_storage_path(str(legacy)) == legacy.resolve()
